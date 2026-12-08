use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use crate::authority::cpi_resolve_market;
use crate::constants::*;
use crate::errors::CrierError;
use crate::events::CallResolved;
use crate::pm_amm::program::PmAmm;
use crate::price::{outcome, read_first_price_after, read_price, to_common_expo, PriceView};
use crate::state::{Call, CallStatus, CallerProfile, Config, Outcome};

#[derive(Accounts)]
pub struct ResolveCall<'info> {
    /// Anyone (keeper, winner, curious visitor). Only pays the tx fee.
    pub resolver: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(mut, seeds = [CALL_SEED, call.pm_market.as_ref()], bump = call.bump)]
    pub call: Box<Account<'info, Call>>,

    #[account(mut, seeds = [PROFILE_SEED, call.caller.as_ref()], bump = caller_profile.bump)]
    pub caller_profile: Box<Account<'info, CallerProfile>>,

    #[account(seeds = [AUTHORITY_SEED, call.caller.as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    /// CHECK: must be the call's pm-AMM market.
    #[account(mut, address = call.pm_market)]
    pub market: UncheckedAccount<'info>,

    /// Sponsor Pyth feed account (owner = Pyth Receiver, checked by Anchor).
    pub price_update: Box<Account<'info, PriceUpdateV2>>,

    pub pm_amm_program: Program<'info, PmAmm>,
}

/// Permissionless resolution (FR-08..10). The outcome is always computed from
/// the sponsor Pyth account; the caller of this instruction supplies no result.
pub fn resolve_call_handler(ctx: Context<ResolveCall>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let call = &ctx.accounts.call;

    match call.status {
        CallStatus::Open => {}
        CallStatus::Resolved => return err!(CrierError::AlreadyResolved),
        CallStatus::Stale => return err!(CrierError::CallStale),
    }
    require!(now >= call.end_ts, CrierError::NotExpired);
    require!(!ctx.accounts.config.exact_only, CrierError::ExactResolutionOnly);

    let entry = ctx
        .accounts
        .config
        .feed(&call.feed_id)
        .ok_or(CrierError::FeedNotAllowed)?;
    let p = read_price(&ctx.accounts.price_update, &ctx.accounts.price_update.key(), entry)?;
    let window_end = call
        .end_ts
        .checked_add(entry.max_publish_delay)
        .ok_or(CrierError::MathOverflow)?;
    require!(
        p.publish_time >= call.end_ts && p.publish_time <= window_end,
        CrierError::OutsideWindow
    );

    settle(
        &mut ctx.accounts.call,
        &mut ctx.accounts.caller_profile,
        &ctx.accounts.caller_authority,
        &ctx.accounts.market,
        &ctx.accounts.pm_amm_program,
        ctx.bumps.caller_authority,
        p,
    )
}

#[derive(Accounts)]
pub struct ResolveCallExact<'info> {
    /// Anyone. Only pays the tx fee.
    pub resolver: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(mut, seeds = [CALL_SEED, call.pm_market.as_ref()], bump = call.bump)]
    pub call: Box<Account<'info, Call>>,

    #[account(mut, seeds = [PROFILE_SEED, call.caller.as_ref()], bump = caller_profile.bump)]
    pub caller_profile: Box<Account<'info, CallerProfile>>,

    #[account(seeds = [AUTHORITY_SEED, call.caller.as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    /// CHECK: must be the call's pm-AMM market.
    #[account(mut, address = call.pm_market)]
    pub market: UncheckedAccount<'info>,

    /// Any `PriceUpdateV2` owned by the Pyth Receiver (Anchor checks the owner),
    /// e.g. a historical update posted for this resolution.
    pub price_update: Box<Account<'info, PriceUpdateV2>>,

    pub pm_amm_program: Program<'info, PmAmm>,
}

/// B4: resolves an Open or Stale call from the unique first Pyth price at or after
/// `end_ts` (`prev_publish_time < end_ts <= publish_time`, fully verified). Pyth
/// keeps that update forever, so a call never needs an admin to settle it.
pub fn resolve_call_exact_handler(ctx: Context<ResolveCallExact>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let call = &ctx.accounts.call;
    require!(call.status != CallStatus::Resolved, CrierError::AlreadyResolved);
    require!(now >= call.end_ts, CrierError::NotExpired);
    let entry = ctx.accounts.config.feed(&call.feed_id).ok_or(CrierError::FeedNotAllowed)?;
    let p = read_first_price_after(&ctx.accounts.price_update, entry, call.end_ts)?;

    settle(
        &mut ctx.accounts.call,
        &mut ctx.accounts.caller_profile,
        &ctx.accounts.caller_authority,
        &ctx.accounts.market,
        &ctx.accounts.pm_amm_program,
        ctx.bumps.caller_authority,
        p,
    )
}

/// Shared tail: resolve the pm-AMM market, record the result and the caller's record.
fn settle<'info>(
    call: &mut Account<'info, Call>,
    profile: &mut Account<'info, CallerProfile>,
    caller_authority: &SystemAccount<'info>,
    market: &UncheckedAccount<'info>,
    pm_amm_program: &Program<'info, PmAmm>,
    authority_bump: u8,
    p: PriceView,
) -> Result<()> {
    let (price_n, target_n) = to_common_expo(p.price, p.expo, call.target_price, call.target_expo)?;
    let result = outcome(call.direction, price_n, target_n);

    cpi_resolve_market(pm_amm_program, caller_authority, market, &call.caller, authority_bump, result == Outcome::Yes)?;

    // A Stale call already left the open count in mark_stale.
    if call.status == CallStatus::Open {
        profile.open_calls = profile.open_calls.saturating_sub(1);
    }
    call.status = CallStatus::Resolved;
    call.outcome = result;
    call.resolved_price = p.price;
    call.resolved_expo = p.expo;
    call.resolved_publish_time = p.publish_time;

    match result {
        Outcome::Yes => profile.calls_won = profile.calls_won.checked_add(1).ok_or(CrierError::MathOverflow)?,
        _ => profile.calls_lost = profile.calls_lost.checked_add(1).ok_or(CrierError::MathOverflow)?,
    }

    emit!(CallResolved {
        call: call.key(),
        caller: call.caller,
        outcome: result,
        resolved_price: p.price,
        resolved_expo: p.expo,
        publish_time: p.publish_time,
        admin_resolved: false,
    });
    Ok(())
}
