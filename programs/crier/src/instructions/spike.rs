//! SPIKE (T0.4): prove that a Crier PDA can act as pm-AMM `market.authority`
//! through CPI (create + resolve). Replaced by `create_call` / `resolve_call`.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

use crate::constants::*;
use crate::pm_amm::{self, program::PmAmm, types::Side};

#[derive(Accounts)]
pub struct SpikeCreate<'info> {
    pub caller: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    /// Data-less, System-owned PDA that becomes `market.authority` and rent payer.
    #[account(mut, seeds = [AUTHORITY_SEED, caller.key().as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    /// CHECK: created and validated by pm-AMM (seeds ["market", market_id]).
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM.
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: created by pm-AMM.
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: created by Metaplex via pm-AMM.
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: created by Metaplex via pm-AMM.
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: address checked by pm-AMM.
    pub token_metadata_program: UncheckedAccount<'info>,

    pub pm_amm_program: Program<'info, PmAmm>,
    pub system_program: Program<'info, System>,
    /// CHECK: checked by pm-AMM.
    pub token_program: UncheckedAccount<'info>,
    pub rent: Sysvar<'info, Rent>,
}

/// Lamports `initialize_market` will draw from the authority, plus the
/// rent-exempt minimum for the (data-less) authority itself.
pub fn required_authority_lamports(rent: &Rent) -> u64 {
    rent.minimum_balance(PM_MARKET_LEN)
        + 2 * rent.minimum_balance(SPL_MINT_LEN)
        + rent.minimum_balance(SPL_TOKEN_ACCOUNT_LEN)
        + 2 * (rent.minimum_balance(METAPLEX_METADATA_MAX_LEN) + METAPLEX_CREATE_FEE_LAMPORTS)
        + rent.minimum_balance(0)
}

pub fn spike_create_handler(
    ctx: Context<SpikeCreate>,
    market_id: u64,
    end_ts: i64,
    name: String,
    initial_price_bps: u16,
) -> Result<()> {
    let accts = &ctx.accounts;

    // 1) Top up the authority PDA so it can pay pm-AMM's rent.
    let needed = required_authority_lamports(&Rent::get()?);
    let have = accts.caller_authority.lamports();
    if needed > have {
        system_program::transfer(
            CpiContext::new(
                accts.system_program.key(),
                Transfer {
                    from: accts.payer.to_account_info(),
                    to: accts.caller_authority.to_account_info(),
                },
            ),
            needed - have,
        )?;
    }

    // 2) CPI initialize_market signed by the PDA.
    let caller_key = accts.caller.key();
    let bump = [ctx.bumps.caller_authority];
    let seeds: &[&[u8]] = &[AUTHORITY_SEED, caller_key.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];

    pm_amm::cpi::initialize_market(
        CpiContext::new_with_signer(
            accts.pm_amm_program.key(),
            pm_amm::cpi::accounts::InitializeMarket {
                authority: accts.caller_authority.to_account_info(),
                market: accts.market.to_account_info(),
                collateral_mint: accts.collateral_mint.to_account_info(),
                yes_mint: accts.yes_mint.to_account_info(),
                no_mint: accts.no_mint.to_account_info(),
                vault: accts.vault.to_account_info(),
                yes_metadata: accts.yes_metadata.to_account_info(),
                no_metadata: accts.no_metadata.to_account_info(),
                token_metadata_program: accts.token_metadata_program.to_account_info(),
                system_program: accts.system_program.to_account_info(),
                token_program: accts.token_program.to_account_info(),
                rent: accts.rent.to_account_info(),
            },
            signer,
        ),
        market_id,
        end_ts,
        name,
        initial_price_bps,
    )?;
    Ok(())
}

#[derive(Accounts)]
pub struct SpikeResolve<'info> {
    /// CHECK: only used to derive the authority PDA.
    pub caller: UncheckedAccount<'info>,

    #[account(seeds = [AUTHORITY_SEED, caller.key().as_ref()], bump)]
    pub caller_authority: SystemAccount<'info>,

    /// CHECK: validated by pm-AMM (authority == signer).
    #[account(mut)]
    pub market: UncheckedAccount<'info>,

    pub pm_amm_program: Program<'info, PmAmm>,
}

pub fn spike_resolve_handler(ctx: Context<SpikeResolve>, yes_wins: bool) -> Result<()> {
    let accts = &ctx.accounts;
    let caller_key = accts.caller.key();
    let bump = [ctx.bumps.caller_authority];
    let seeds: &[&[u8]] = &[AUTHORITY_SEED, caller_key.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];

    pm_amm::cpi::resolve_market(
        CpiContext::new_with_signer(
            accts.pm_amm_program.key(),
            pm_amm::cpi::accounts::ResolveMarket {
                signer: accts.caller_authority.to_account_info(),
                market: accts.market.to_account_info(),
            },
            signer,
        ),
        if yes_wins { Side::Yes } else { Side::No },
    )?;
    Ok(())
}
