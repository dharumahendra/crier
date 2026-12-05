use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::PriceUpdateV2;

use crate::authority::cpi_resolve_market;
use crate::constants::*;
use crate::errors::CrierError;
use crate::events::CallResolved;
use crate::pm_amm::program::PmAmm;
use crate::price::{outcome, read_price, to_common_expo};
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

    let (price_n, target_n) = to_common_expo(p.price, p.expo, call.target_price, call.target_expo)?;
    let result = outcome(call.direction, price_n, target_n);

    cpi_resolve_market(
        &ctx.accounts.pm_amm_program,
        &ctx.accounts.caller_authority,
        &ctx.accounts.market,
        &call.caller,
        ctx.bumps.caller_authority,
        result == Outcome::Yes,
    )?;

    let call_key = ctx.accounts.call.key();
    let call = &mut ctx.accounts.call;
    call.status = CallStatus::Resolved;
    call.outcome = result;
    call.resolved_price = p.price;
    call.resolved_expo = p.expo;
    call.resolved_publish_time = p.publish_time;

    let profile = &mut ctx.accounts.caller_profile;
    profile.open_calls = profile.open_calls.saturating_sub(1);
    match result {
        Outcome::Yes => profile.calls_won = profile.calls_won.checked_add(1).ok_or(CrierError::MathOverflow)?,
        _ => profile.calls_lost = profile.calls_lost.checked_add(1).ok_or(CrierError::MathOverflow)?,
    }

    emit!(CallResolved {
        call: call_key,
        caller: call.caller,
        outcome: result,
        resolved_price: p.price,
        resolved_expo: p.expo,
        publish_time: p.publish_time,
        admin_resolved: false,
    });
    Ok(())
}
