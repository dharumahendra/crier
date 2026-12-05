use anchor_lang::prelude::*;

use crate::authority::cpi_resolve_market;
use crate::constants::*;
use crate::errors::CrierError;
use crate::events::CallResolved;
use crate::pm_amm::program::PmAmm;
use crate::state::{Call, CallStatus, CallerProfile, Config, Outcome};

#[derive(Accounts)]
pub struct MarkStale<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(mut, seeds = [CALL_SEED, call.pm_market.as_ref()], bump = call.bump)]
    pub call: Box<Account<'info, Call>>,

    #[account(mut, seeds = [PROFILE_SEED, call.caller.as_ref()], bump = caller_profile.bump)]
    pub caller_profile: Box<Account<'info, CallerProfile>>,
}

/// FR-16: anyone may flag a call Stale once `end_ts + void_after` passed
/// without a valid resolution.
pub fn mark_stale_handler(ctx: Context<MarkStale>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let call = &mut ctx.accounts.call;
    match call.status {
        CallStatus::Open => {}
        CallStatus::Resolved => return err!(CrierError::AlreadyResolved),
        CallStatus::Stale => return err!(CrierError::CallStale),
    }
    let deadline = call
        .end_ts
        .checked_add(ctx.accounts.config.void_after)
        .ok_or(CrierError::MathOverflow)?;
    require!(now >= deadline, CrierError::NotExpired);

    call.status = CallStatus::Stale;
    let profile = &mut ctx.accounts.caller_profile;
    profile.open_calls = profile.open_calls.saturating_sub(1);
    Ok(())
}

#[derive(Accounts)]
pub struct AdminResolveStale<'info> {
    pub admin: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ CrierError::Unauthorized)]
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

    pub pm_amm_program: Program<'info, PmAmm>,
}

/// FR-16: admin settles a Stale call from the nearest public Pyth price.
/// Publicly labelled `admin_resolved`; not counted as a win or loss.
pub fn admin_resolve_stale_handler(ctx: Context<AdminResolveStale>, yes_wins: bool) -> Result<()> {
    require!(
        ctx.accounts.call.status == CallStatus::Stale,
        CrierError::NotStale
    );
    let caller = ctx.accounts.call.caller;
    cpi_resolve_market(
        &ctx.accounts.pm_amm_program,
        &ctx.accounts.caller_authority,
        &ctx.accounts.market,
        &caller,
        ctx.bumps.caller_authority,
        yes_wins,
    )?;

    let result = if yes_wins { Outcome::Yes } else { Outcome::No };
    let call_key = ctx.accounts.call.key();
    let call = &mut ctx.accounts.call;
    call.status = CallStatus::Resolved;
    call.outcome = result;
    call.admin_resolved = true;

    let profile = &mut ctx.accounts.caller_profile;
    profile.calls_admin_resolved = profile
        .calls_admin_resolved
        .checked_add(1)
        .ok_or(CrierError::MathOverflow)?;

    emit!(CallResolved {
        call: call_key,
        caller,
        outcome: result,
        resolved_price: 0,
        resolved_expo: 0,
        publish_time: 0,
        admin_resolved: true,
    });
    Ok(())
}
