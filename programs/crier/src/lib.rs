use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod price;
pub mod pricing_check;
pub mod state;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r");

// Typed CPI bindings generated from idls/pm_amm.json.
declare_program!(pm_amm);

#[program]
pub mod crier {
    use super::*;

    /// SPIKE (temporary): create a pm-AMM market whose authority is the caller PDA.
    pub fn spike_create(
        ctx: Context<SpikeCreate>,
        market_id: u64,
        end_ts: i64,
        name: String,
        initial_price_bps: u16,
    ) -> Result<()> {
        instructions::spike::spike_create_handler(ctx, market_id, end_ts, name, initial_price_bps)
    }

    /// SPIKE (temporary, no checks): resolve a pm-AMM market signed by the caller PDA.
    pub fn spike_resolve(ctx: Context<SpikeResolve>, yes_wins: bool) -> Result<()> {
        instructions::spike::spike_resolve_handler(ctx, yes_wins)
    }
}
