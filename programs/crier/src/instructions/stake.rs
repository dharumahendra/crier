use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::errors::CrierError;
use crate::events::{StakeAdded, StakeSettled};
use crate::state::{Call, CallStatus, Config, Outcome, Stake};

#[derive(Accounts)]
pub struct StakeOnCall<'info> {
    /// The call's caller; pays the rent of the stake record and vault.
    #[account(mut)]
    pub caller: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(
        seeds = [CALL_SEED, call.pm_market.as_ref()],
        bump = call.bump,
        constraint = call.caller == caller.key() @ CrierError::Unauthorized,
    )]
    pub call: Box<Account<'info, Call>>,

    #[account(
        init_if_needed,
        payer = caller,
        space = 8 + Stake::INIT_SPACE,
        seeds = [STAKE_SEED, call.key().as_ref()],
        bump,
    )]
    pub stake: Box<Account<'info, Stake>>,

    #[account(
        init_if_needed,
        payer = caller,
        seeds = [STAKE_VAULT_SEED, call.key().as_ref()],
        bump,
        token::mint = collateral_mint,
        token::authority = stake,
    )]
    pub stake_vault: Box<Account<'info, TokenAccount>>,

    #[account(address = config.collateral_mint @ CrierError::WrongCollateralMint)]
    pub collateral_mint: Box<Account<'info, Mint>>,

    #[account(
        mut,
        constraint = caller_usdc.owner == caller.key() @ CrierError::Unauthorized,
        constraint = caller_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub caller_usdc: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

/// B7: the stake window is the first STAKE_WINDOW_SECS or the first quarter of
/// the call, whichever is shorter, so a caller cannot add "conviction" on a short
/// call once the price has mostly decided it.
pub fn stake_window_end(created_ts: i64, end_ts: i64) -> Result<i64> {
    let quarter = end_ts.checked_sub(created_ts).ok_or(CrierError::MathOverflow)? / 4;
    created_ts.checked_add(STAKE_WINDOW_SECS.min(quarter)).ok_or(error!(CrierError::MathOverflow))
}

/// B1 stage 2: lock mUSDC on the caller's own open call, inside `stake_window_end`.
/// It stays locked until the call settles; no early exit.
pub fn stake_on_call_handler(ctx: Context<StakeOnCall>, amount: u64) -> Result<()> {
    require!(amount > 0, CrierError::ZeroAmount);
    let now = Clock::get()?.unix_timestamp;
    let call = &ctx.accounts.call;
    require!(call.status == CallStatus::Open, CrierError::AlreadyResolved);
    require!(now < call.end_ts, CrierError::StakeWindowClosed);
    require!(now <= stake_window_end(call.created_ts, call.end_ts)?, CrierError::StakeWindowClosed);

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.caller_usdc.to_account_info(),
                to: ctx.accounts.stake_vault.to_account_info(),
                authority: ctx.accounts.caller.to_account_info(),
            },
        ),
        amount,
    )?;

    let call_key = ctx.accounts.call.key();
    let caller_key = ctx.accounts.caller.key();
    let stake = &mut ctx.accounts.stake;
    if stake.call == Pubkey::default() {
        stake.call = call_key;
        stake.caller = caller_key;
        stake.created_ts = now;
        stake.bump = ctx.bumps.stake;
        stake.vault_bump = ctx.bumps.stake_vault;
    }
    stake.amount = stake.amount.checked_add(amount).ok_or(CrierError::MathOverflow)?;

    emit!(StakeAdded { call: call_key, caller: caller_key, amount, total: stake.amount });
    Ok(())
}

#[derive(Accounts)]
pub struct SettleStake<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(seeds = [CALL_SEED, call.pm_market.as_ref()], bump = call.bump)]
    pub call: Box<Account<'info, Call>>,

    #[account(
        mut,
        seeds = [STAKE_SEED, call.key().as_ref()],
        bump = stake.bump,
        close = caller,
    )]
    pub stake: Box<Account<'info, Stake>>,

    #[account(mut, seeds = [STAKE_VAULT_SEED, call.key().as_ref()], bump = stake.vault_bump)]
    pub stake_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: receives the rent back; must be the staking caller.
    #[account(mut, address = stake.caller @ CrierError::Unauthorized)]
    pub caller: UncheckedAccount<'info>,

    #[account(
        mut,
        constraint = caller_usdc.owner == stake.caller @ CrierError::Unauthorized,
        constraint = caller_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub caller_usdc: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = treasury_usdc.owner == config.treasury @ CrierError::Unauthorized,
        constraint = treasury_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub treasury_usdc: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

/// Permissionless once the call is resolved: a win returns the stake, a loss sends
/// it to the treasury. A Stale call waits for `resolve_call_exact` (B4), so going
/// stale is never a way out of a loss. Calls settled by the former admin path
/// (`admin_resolved`, before B4) still refund.
pub fn settle_stake_handler(ctx: Context<SettleStake>) -> Result<()> {
    let call = &ctx.accounts.call;
    let returned = match call.status {
        CallStatus::Open | CallStatus::Stale => return err!(CrierError::NotSettled),
        CallStatus::Resolved => call.admin_resolved || call.outcome == Outcome::Yes,
    };
    let amount = ctx.accounts.stake_vault.amount;
    let call_key = call.key();
    let bump = [ctx.accounts.stake.bump];
    let seeds: &[&[u8]] = &[STAKE_SEED, call_key.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];
    let tp = ctx.accounts.token_program.key();
    let to = if returned {
        ctx.accounts.caller_usdc.to_account_info()
    } else {
        ctx.accounts.treasury_usdc.to_account_info()
    };
    if amount > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                tp,
                Transfer {
                    from: ctx.accounts.stake_vault.to_account_info(),
                    to,
                    authority: ctx.accounts.stake.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;
    }
    token::close_account(CpiContext::new_with_signer(
        tp,
        CloseAccount {
            account: ctx.accounts.stake_vault.to_account_info(),
            destination: ctx.accounts.caller.to_account_info(),
            authority: ctx.accounts.stake.to_account_info(),
        },
        signer,
    ))?;

    emit!(StakeSettled { call: call_key, caller: ctx.accounts.stake.caller, amount, returned });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stake_window_is_ten_minutes_or_a_quarter_of_the_call() {
        // 15-minute call: 225 s
        assert_eq!(stake_window_end(1_000, 1_000 + 900).unwrap(), 1_225);
        // one-hour call: capped at 10 minutes
        assert_eq!(stake_window_end(1_000, 1_000 + 3_600).unwrap(), 1_600);
        // exactly 40 minutes: both 600 s
        assert_eq!(stake_window_end(1_000, 1_000 + 2_400).unwrap(), 1_600);
    }
}
