use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::errors::CrierError;
use crate::events::FeesWithdrawn;
use crate::state::{CallerProfile, Config};

#[derive(Accounts)]
pub struct WithdrawFees<'info> {
    pub caller: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Box<Account<'info, Config>>,

    #[account(mut, seeds = [PROFILE_SEED, caller.key().as_ref()], bump = caller_profile.bump)]
    pub caller_profile: Box<Account<'info, CallerProfile>>,

    /// Derived from the signer, so only the caller can move its own fees (FR-12).
    #[account(seeds = [AUTHORITY_SEED, caller.key().as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    /// Token account holding creator fees (owner = authority PDA; the app uses its ATA).
    #[account(
        mut,
        constraint = authority_usdc.owner == caller_authority.key() @ CrierError::Unauthorized,
        constraint = authority_usdc.mint == config.collateral_mint @ CrierError::WrongCollateralMint,
    )]
    pub authority_usdc: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = caller_usdc.owner == caller.key() @ CrierError::Unauthorized,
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

/// FR-11: sweep the authority's fee balance; `fee_split_bps` to the treasury,
/// the rest to the caller.
pub fn withdraw_fees_handler(ctx: Context<WithdrawFees>) -> Result<()> {
    let amount = ctx.accounts.authority_usdc.amount;
    require!(amount > 0, CrierError::NoFees);

    let to_treasury = u64::try_from(
        (amount as u128)
            .checked_mul(ctx.accounts.config.fee_split_bps as u128)
            .ok_or(CrierError::MathOverflow)?
            / 10_000,
    )
    .map_err(|_| CrierError::MathOverflow)?;
    let to_caller = amount - to_treasury;

    let caller_key = ctx.accounts.caller.key();
    let bump = [ctx.bumps.caller_authority];
    let seeds: &[&[u8]] = &[AUTHORITY_SEED, caller_key.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];
    let tp = ctx.accounts.token_program.key();

    if to_treasury > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                tp,
                Transfer {
                    from: ctx.accounts.authority_usdc.to_account_info(),
                    to: ctx.accounts.treasury_usdc.to_account_info(),
                    authority: ctx.accounts.caller_authority.to_account_info(),
                },
                signer,
            ),
            to_treasury,
        )?;
    }
    if to_caller > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                tp,
                Transfer {
                    from: ctx.accounts.authority_usdc.to_account_info(),
                    to: ctx.accounts.caller_usdc.to_account_info(),
                    authority: ctx.accounts.caller_authority.to_account_info(),
                },
                signer,
            ),
            to_caller,
        )?;
    }

    let profile = &mut ctx.accounts.caller_profile;
    profile.fees_withdrawn = profile
        .fees_withdrawn
        .checked_add(to_caller)
        .ok_or(CrierError::MathOverflow)?;

    emit!(FeesWithdrawn {
        caller: caller_key,
        to_caller,
        to_treasury,
    });
    Ok(())
}
