//! Caller authority PDA helpers: rent top-up and CPI signing into pm-AMM.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

use crate::constants::*;
use crate::pm_amm::{self, types::Side};

/// Lamports `initialize_market` draws from the authority (4 accounts, 2 Metaplex
/// metadata accounts + Metaplex create fees), plus the rent-exempt minimum the
/// data-less authority keeps for itself.
pub fn required_authority_lamports(rent: &Rent) -> u64 {
    rent.minimum_balance(PM_MARKET_LEN)
        + 2 * rent.minimum_balance(SPL_MINT_LEN)
        + rent.minimum_balance(SPL_TOKEN_ACCOUNT_LEN)
        + 2 * (rent.minimum_balance(METAPLEX_METADATA_MAX_LEN) + METAPLEX_CREATE_FEE_LAMPORTS)
        + rent.minimum_balance(0)
}

/// FR-17: move only the missing lamports from `payer` into the authority PDA.
pub fn top_up_authority<'info>(
    payer: &Signer<'info>,
    authority: &SystemAccount<'info>,
    system_program: &Program<'info, System>,
) -> Result<u64> {
    let needed = required_authority_lamports(&Rent::get()?);
    let have = authority.lamports();
    if needed <= have {
        return Ok(0);
    }
    let amount = needed - have;
    system_program::transfer(
        CpiContext::new(
            system_program.key(),
            Transfer {
                from: payer.to_account_info(),
                to: authority.to_account_info(),
            },
        ),
        amount,
    )?;
    Ok(amount)
}

/// CPI `pm_amm::resolve_market`, signed by the caller authority PDA.
pub fn cpi_resolve_market<'info>(
    pm_amm_program: &Program<'info, pm_amm::program::PmAmm>,
    authority: &SystemAccount<'info>,
    market: &UncheckedAccount<'info>,
    caller: &Pubkey,
    authority_bump: u8,
    yes_wins: bool,
) -> Result<()> {
    let bump = [authority_bump];
    let seeds: &[&[u8]] = &[AUTHORITY_SEED, caller.as_ref(), &bump];
    let signer: &[&[&[u8]]] = &[seeds];
    pm_amm::cpi::resolve_market(
        CpiContext::new_with_signer(
            pm_amm_program.key(),
            pm_amm::cpi::accounts::ResolveMarket {
                signer: authority.to_account_info(),
                market: market.to_account_info(),
            },
            signer,
        ),
        if yes_wins { Side::Yes } else { Side::No },
    )
}
