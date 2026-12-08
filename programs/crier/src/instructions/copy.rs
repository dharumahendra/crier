use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::errors::CrierError;
use crate::events::CopyExecuted;
use crate::pm_amm::{self, program::PmAmm, types::SwapDirection};
use crate::state::{Call, CallStatus, Config, CopyPosition, CopyVault};

fn check_settings(amount_per_call: u64, max_open: u8) -> Result<()> {
    require!(amount_per_call > 0, CrierError::BadCopySettings);
    require!((1..=COPY_MAX_OPEN).contains(&max_open), CrierError::BadCopySettings);
    Ok(())
}

/// Least tokens a copy accepts: mUSDC after the 2% fee, at the call's opening
/// price for that side plus COPY_SLIPPAGE_BPS. Pure, unit-tested below.
pub fn copy_min_output(amount_in: u64, initial_price_bps: u16, fade: bool) -> Result<u64> {
    let side_bps = if fade { 10_000 - initial_price_bps as u64 } else { initial_price_bps as u64 };
    require!(side_bps > 0, CrierError::BadInitialPrice);
    let num = (amount_in as u128)
        .checked_mul((10_000 - PM_SWAP_FEE_BPS) as u128)
        .and_then(|v| v.checked_mul(10_000))
        .ok_or(CrierError::MathOverflow)?;
    let den = (side_bps as u128) * ((10_000 + COPY_SLIPPAGE_BPS) as u128);
    u64::try_from(num / den).map_err(|_| error!(CrierError::MathOverflow))
}

// ------------------------------------------------------------------ open

#[derive(Accounts)]
pub struct CopyOpen<'info> {
    #[account(mut)]
    pub follower: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    /// CHECK: the wallet to copy; only its key is stored.
    pub caller: UncheckedAccount<'info>,

    #[account(
        init,
        payer = follower,
        space = 8 + CopyVault::INIT_SPACE,
        seeds = [COPY_SEED, follower.key().as_ref(), caller.key().as_ref()],
        bump,
    )]
    pub vault: Box<Account<'info, CopyVault>>,

    /// Data-less signer of the copied swaps.
    #[account(seeds = [COPY_TRADER_SEED, vault.key().as_ref()], bump)]
    pub trader: SystemAccount<'info>,

    #[account(
        init_if_needed,
        payer = follower,
        associated_token::mint = collateral_mint,
        associated_token::authority = trader,
    )]
    pub trader_usdc: Box<Account<'info, TokenAccount>>,

    #[account(address = config.collateral_mint @ CrierError::WrongCollateralMint)]
    pub collateral_mint: Box<Account<'info, Mint>>,

    #[account(
        mut,
        constraint = follower_usdc.owner == follower.key() @ CrierError::Unauthorized,
        constraint = follower_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub follower_usdc: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn copy_open_handler(ctx: Context<CopyOpen>, amount_per_call: u64, max_open: u8, fade: bool, deposit: u64) -> Result<()> {
    check_settings(amount_per_call, max_open)?;
    require!(ctx.accounts.follower.key() != ctx.accounts.caller.key(), CrierError::BadCopySettings);
    if deposit > 0 {
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                Transfer {
                    from: ctx.accounts.follower_usdc.to_account_info(),
                    to: ctx.accounts.trader_usdc.to_account_info(),
                    authority: ctx.accounts.follower.to_account_info(),
                },
            ),
            deposit,
        )?;
    }
    let v = &mut ctx.accounts.vault;
    v.follower = ctx.accounts.follower.key();
    v.caller = ctx.accounts.caller.key();
    v.amount_per_call = amount_per_call;
    v.max_open = max_open;
    v.open = 0;
    v.fade = fade;
    v.active = true;
    v.executed = 0;
    v.bump = ctx.bumps.vault;
    v.trader_bump = ctx.bumps.trader;
    Ok(())
}

// ------------------------------------------------------------------ follower controls

#[derive(Accounts)]
pub struct CopyUpdate<'info> {
    pub follower: Signer<'info>,
    #[account(
        mut,
        seeds = [COPY_SEED, follower.key().as_ref(), vault.caller.as_ref()],
        bump = vault.bump,
        has_one = follower @ CrierError::Unauthorized,
    )]
    pub vault: Box<Account<'info, CopyVault>>,
}

pub fn copy_update_handler(ctx: Context<CopyUpdate>, amount_per_call: u64, max_open: u8, fade: bool, active: bool) -> Result<()> {
    check_settings(amount_per_call, max_open)?;
    let v = &mut ctx.accounts.vault;
    v.amount_per_call = amount_per_call;
    v.max_open = max_open;
    v.fade = fade;
    v.active = active;
    Ok(())
}

#[derive(Accounts)]
pub struct CopyFunds<'info> {
    pub follower: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(
        seeds = [COPY_SEED, follower.key().as_ref(), vault.caller.as_ref()],
        bump = vault.bump,
        has_one = follower @ CrierError::Unauthorized,
    )]
    pub vault: Box<Account<'info, CopyVault>>,

    #[account(seeds = [COPY_TRADER_SEED, vault.key().as_ref()], bump = vault.trader_bump)]
    pub trader: SystemAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.collateral_mint,
        associated_token::authority = trader,
    )]
    pub trader_usdc: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = follower_usdc.owner == follower.key() @ CrierError::Unauthorized,
        constraint = follower_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub follower_usdc: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

pub fn copy_deposit_handler(ctx: Context<CopyFunds>, amount: u64) -> Result<()> {
    require!(amount > 0, CrierError::ZeroAmount);
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.follower_usdc.to_account_info(),
                to: ctx.accounts.trader_usdc.to_account_info(),
                authority: ctx.accounts.follower.to_account_info(),
            },
        ),
        amount,
    )
}

/// The follower takes idle mUSDC back at any time (open positions stay until settled).
pub fn copy_withdraw_handler(ctx: Context<CopyFunds>, amount: u64) -> Result<()> {
    require!(amount > 0, CrierError::ZeroAmount);
    let vault_key = ctx.accounts.vault.key();
    let bump = [ctx.accounts.vault.trader_bump];
    let seeds: &[&[u8]] = &[COPY_TRADER_SEED, vault_key.as_ref(), &bump];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.trader_usdc.to_account_info(),
                to: ctx.accounts.follower_usdc.to_account_info(),
                authority: ctx.accounts.trader.to_account_info(),
            },
            &[seeds],
        ),
        amount,
    )
}

#[derive(Accounts)]
pub struct CopyClose<'info> {
    #[account(mut)]
    pub follower: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(
        mut,
        seeds = [COPY_SEED, follower.key().as_ref(), vault.caller.as_ref()],
        bump = vault.bump,
        has_one = follower @ CrierError::Unauthorized,
        close = follower,
    )]
    pub vault: Box<Account<'info, CopyVault>>,

    #[account(seeds = [COPY_TRADER_SEED, vault.key().as_ref()], bump = vault.trader_bump)]
    pub trader: SystemAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.collateral_mint,
        associated_token::authority = trader,
    )]
    pub trader_usdc: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = follower_usdc.owner == follower.key() @ CrierError::Unauthorized,
        constraint = follower_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub follower_usdc: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

/// Everything back to the follower and the vault closed; only with no open positions.
pub fn copy_close_handler(ctx: Context<CopyClose>) -> Result<()> {
    require!(ctx.accounts.vault.open == 0, CrierError::CopyStillOpen);
    let vault_key = ctx.accounts.vault.key();
    let bump = [ctx.accounts.vault.trader_bump];
    let seeds: &[&[u8]] = &[COPY_TRADER_SEED, vault_key.as_ref(), &bump];
    let tp = ctx.accounts.token_program.key();
    let amount = ctx.accounts.trader_usdc.amount;
    if amount > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                tp,
                Transfer {
                    from: ctx.accounts.trader_usdc.to_account_info(),
                    to: ctx.accounts.follower_usdc.to_account_info(),
                    authority: ctx.accounts.trader.to_account_info(),
                },
                &[seeds],
            ),
            amount,
        )?;
    }
    token::close_account(CpiContext::new_with_signer(
        tp,
        CloseAccount {
            account: ctx.accounts.trader_usdc.to_account_info(),
            destination: ctx.accounts.follower.to_account_info(),
            authority: ctx.accounts.trader.to_account_info(),
        },
        &[seeds],
    ))
}

// ------------------------------------------------------------------ execute

#[derive(Accounts)]
pub struct CopyExecute<'info> {
    /// Anyone (the keeper); pays the position record and the trader's YES/NO accounts, refunded at settle.
    #[account(mut)]
    pub executor: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(
        mut,
        seeds = [COPY_SEED, vault.follower.as_ref(), vault.caller.as_ref()],
        bump = vault.bump,
    )]
    pub vault: Box<Account<'info, CopyVault>>,

    /// CHECK: data-less PDA that signs the swap; seeds checked.
    #[account(mut, seeds = [COPY_TRADER_SEED, vault.key().as_ref()], bump = vault.trader_bump)]
    pub trader: UncheckedAccount<'info>,

    #[account(
        seeds = [CALL_SEED, call.pm_market.as_ref()],
        bump = call.bump,
        constraint = call.caller == vault.caller @ CrierError::WrongCaller,
    )]
    pub call: Box<Account<'info, Call>>,

    #[account(
        init,
        payer = executor,
        space = 8 + CopyPosition::INIT_SPACE,
        seeds = [COPY_POS_SEED, vault.key().as_ref(), call.key().as_ref()],
        bump,
    )]
    pub position: Box<Account<'info, CopyPosition>>,

    /// CHECK: the call's pm-AMM market.
    #[account(mut, address = call.pm_market)]
    pub market: UncheckedAccount<'info>,

    #[account(address = config.collateral_mint @ CrierError::WrongCollateralMint)]
    pub collateral_mint: Box<Account<'info, Mint>>,

    /// Relation to the market checked by pm-AMM.
    #[account(mut)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub no_mint: Box<Account<'info, Mint>>,

    /// CHECK: pm-AMM market vault (checked by pm-AMM).
    #[account(mut)]
    pub pm_vault: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = collateral_mint,
        associated_token::authority = trader,
    )]
    pub trader_usdc: Box<Account<'info, TokenAccount>>,

    #[account(
        init_if_needed,
        payer = executor,
        associated_token::mint = yes_mint,
        associated_token::authority = trader,
    )]
    pub trader_yes: Box<Account<'info, TokenAccount>>,

    #[account(
        init_if_needed,
        payer = executor,
        associated_token::mint = no_mint,
        associated_token::authority = trader,
    )]
    pub trader_no: Box<Account<'info, TokenAccount>>,

    /// CHECK: pm-AMM DAO fee account (checked by pm-AMM).
    #[account(mut)]
    pub dao_usdc: UncheckedAccount<'info>,

    /// CHECK: creator fee account; pm-AMM requires owner == market.authority.
    #[account(mut)]
    pub creator_usdc: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

/// D2: buys the vault's side of a new call of the copied caller, once per call,
/// inside COPY_WINDOW_SECS, at most `max_open` at a time.
///
/// B3 (sandwich resistance): only `config.keeper` or the vault's own follower may
/// execute, so nobody can wrap the copy between their own buy and sell in one
/// transaction. The executor passes `min_output` from an exact quote of the pool
/// it just read (the keeper uses a 1% tolerance); the program never accepts less
/// than COPY_SLIPPAGE_BPS worse than the opening price, even from the keeper.
pub fn copy_execute_handler(ctx: Context<CopyExecute>, min_output: u64) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let v = &ctx.accounts.vault;
    let call = &ctx.accounts.call;
    let executor = ctx.accounts.executor.key();
    require!(
        executor == v.follower || (executor == ctx.accounts.config.keeper && executor != Pubkey::default()),
        CrierError::NotCopyExecutor
    );
    require!(v.active, CrierError::CopyPaused);
    require!(v.open < v.max_open, CrierError::CopyTooManyOpen);
    require!(call.status == CallStatus::Open && now < call.end_ts, CrierError::CopyWindowClosed);
    let window_end = call.created_ts.checked_add(COPY_WINDOW_SECS).ok_or(CrierError::MathOverflow)?;
    require!(now <= window_end, CrierError::CopyWindowClosed);

    let amount_in = v.amount_per_call;
    let fade = v.fade;
    let min_output = min_output.max(copy_min_output(amount_in, call.initial_price_bps, fade)?);

    let vault_key = v.key();
    let bump = [v.trader_bump];
    let seeds: &[&[u8]] = &[COPY_TRADER_SEED, vault_key.as_ref(), &bump];
    pm_amm::cpi::swap(
        CpiContext::new_with_signer(
            ctx.accounts.pm_amm_program.key(),
            pm_amm::cpi::accounts::Swap {
                signer: ctx.accounts.trader.to_account_info(),
                market: ctx.accounts.market.to_account_info(),
                collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
                yes_mint: ctx.accounts.yes_mint.to_account_info(),
                no_mint: ctx.accounts.no_mint.to_account_info(),
                vault: ctx.accounts.pm_vault.to_account_info(),
                user_collateral: ctx.accounts.trader_usdc.to_account_info(),
                user_yes: ctx.accounts.trader_yes.to_account_info(),
                user_no: ctx.accounts.trader_no.to_account_info(),
                dao_usdc: ctx.accounts.dao_usdc.to_account_info(),
                creator_usdc: Some(ctx.accounts.creator_usdc.to_account_info()),
                token_program: ctx.accounts.token_program.to_account_info(),
            },
            &[seeds],
        ),
        if fade { SwapDirection::UsdcToNo } else { SwapDirection::UsdcToYes },
        amount_in,
        min_output,
    )?;

    let call_key = ctx.accounts.call.key();
    let p = &mut ctx.accounts.position;
    p.vault = vault_key;
    p.call = call_key;
    p.market = ctx.accounts.market.key();
    p.payer = ctx.accounts.executor.key();
    p.amount_in = amount_in;
    p.created_ts = now;
    p.bump = ctx.bumps.position;

    let v = &mut ctx.accounts.vault;
    v.open = v.open.checked_add(1).ok_or(CrierError::MathOverflow)?;
    v.executed = v.executed.checked_add(1).ok_or(CrierError::MathOverflow)?;

    emit!(CopyExecuted { vault: vault_key, call: call_key, amount_in, fade });
    Ok(())
}

// ------------------------------------------------------------------ settle

#[derive(Accounts)]
pub struct CopySettle<'info> {
    pub cranker: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(
        mut,
        seeds = [COPY_SEED, vault.follower.as_ref(), vault.caller.as_ref()],
        bump = vault.bump,
    )]
    pub vault: Box<Account<'info, CopyVault>>,

    /// CHECK: data-less PDA that signs the claim; seeds checked.
    #[account(mut, seeds = [COPY_TRADER_SEED, vault.key().as_ref()], bump = vault.trader_bump)]
    pub trader: UncheckedAccount<'info>,

    #[account(seeds = [CALL_SEED, call.pm_market.as_ref()], bump = call.bump)]
    pub call: Box<Account<'info, Call>>,

    #[account(
        mut,
        seeds = [COPY_POS_SEED, vault.key().as_ref(), call.key().as_ref()],
        bump = position.bump,
        close = payer,
    )]
    pub position: Box<Account<'info, CopyPosition>>,

    /// CHECK: gets the position and token-account rent back.
    #[account(mut, address = position.payer @ CrierError::Unauthorized)]
    pub payer: UncheckedAccount<'info>,

    /// CHECK: the call's pm-AMM market.
    #[account(address = call.pm_market)]
    pub market: UncheckedAccount<'info>,

    #[account(address = config.collateral_mint @ CrierError::WrongCollateralMint)]
    pub collateral_mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub yes_mint: Box<Account<'info, Mint>>,
    #[account(mut)]
    pub no_mint: Box<Account<'info, Mint>>,

    /// CHECK: pm-AMM market vault (checked by pm-AMM).
    #[account(mut)]
    pub pm_vault: UncheckedAccount<'info>,

    #[account(mut, associated_token::mint = collateral_mint, associated_token::authority = trader)]
    pub trader_usdc: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = yes_mint, associated_token::authority = trader)]
    pub trader_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = no_mint, associated_token::authority = trader)]
    pub trader_no: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub pm_amm_program: Program<'info, PmAmm>,
}

/// Permissionless once the call is settled: claim into the vault's mUSDC, close the
/// YES/NO accounts and the position (rent back to whoever paid it), free a slot.
pub fn copy_settle_handler(ctx: Context<CopySettle>) -> Result<()> {
    require!(ctx.accounts.call.status == CallStatus::Resolved, CrierError::NotSettled);
    let vault_key = ctx.accounts.vault.key();
    let bump = [ctx.accounts.vault.trader_bump];
    let seeds: &[&[u8]] = &[COPY_TRADER_SEED, vault_key.as_ref(), &bump];
    let has_tokens = ctx.accounts.trader_yes.amount > 0 || ctx.accounts.trader_no.amount > 0;
    if has_tokens {
        pm_amm::cpi::claim_winnings(
            CpiContext::new_with_signer(
                ctx.accounts.pm_amm_program.key(),
                pm_amm::cpi::accounts::ClaimWinnings {
                    signer: ctx.accounts.trader.to_account_info(),
                    market: ctx.accounts.market.to_account_info(),
                    collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
                    yes_mint: ctx.accounts.yes_mint.to_account_info(),
                    no_mint: ctx.accounts.no_mint.to_account_info(),
                    vault: ctx.accounts.pm_vault.to_account_info(),
                    user_yes: ctx.accounts.trader_yes.to_account_info(),
                    user_no: ctx.accounts.trader_no.to_account_info(),
                    user_collateral: ctx.accounts.trader_usdc.to_account_info(),
                    token_program: ctx.accounts.token_program.to_account_info(),
                },
                &[seeds],
            ),
            0,
        )?;
    }
    let tp = ctx.accounts.token_program.key();
    for acc in [ctx.accounts.trader_yes.to_account_info(), ctx.accounts.trader_no.to_account_info()] {
        // claim_winnings may already have closed it.
        if acc.lamports() == 0 || acc.data_is_empty() {
            continue;
        }
        token::close_account(CpiContext::new_with_signer(
            tp,
            CloseAccount { account: acc, destination: ctx.accounts.payer.to_account_info(), authority: ctx.accounts.trader.to_account_info() },
            &[seeds],
        ))?;
    }
    // claim_winnings closes the YES/NO accounts and refunds their rent to the signer
    // (the trader PDA): pass it on to whoever paid it.
    let trader_lamports = ctx.accounts.trader.lamports();
    if trader_lamports > 0 {
        anchor_lang::system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.key(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.trader.to_account_info(),
                    to: ctx.accounts.payer.to_account_info(),
                },
                &[seeds],
            ),
            trader_lamports,
        )?;
    }
    let v = &mut ctx.accounts.vault;
    v.open = v.open.saturating_sub(1);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn min_output_back_and_fade() {
        // 10 mUSDC at 35%: 9.8 / 0.35 = 28.0 tokens, minus 5% slippage = 26.67
        assert_eq!(copy_min_output(10_000_000, 3_500, false).unwrap(), 26_666_666);
        // fade at 65% NO
        assert_eq!(copy_min_output(10_000_000, 3_500, true).unwrap(), 14_358_974);
        assert!(copy_min_output(1, 10_000, true).is_err());
    }
}
