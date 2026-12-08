use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CrierError;
use crate::state::{Call, CallStatus, CallerProfile, Config};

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
/// without a valid resolution. A Stale call is still settled trustlessly by
/// `resolve_call_exact` (B4: there is no admin resolution any more).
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
