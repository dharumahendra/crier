use anchor_lang::prelude::*;

pub mod authority;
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

    pub fn init_config(ctx: Context<InitConfig>, params: ConfigParams) -> Result<()> {
        instructions::config::init_config_handler(ctx, params)
    }

    pub fn update_config(ctx: Context<UpdateConfig>, params: ConfigParams) -> Result<()> {
        instructions::config::update_config_handler(ctx, params)
    }

    pub fn create_call(ctx: Context<CreateCall>, args: CreateCallArgs) -> Result<()> {
        instructions::create_call::create_call_handler(ctx, args)
    }

    pub fn resolve_call(ctx: Context<ResolveCall>) -> Result<()> {
        instructions::resolve_call::resolve_call_handler(ctx)
    }

    pub fn withdraw_fees(ctx: Context<WithdrawFees>) -> Result<()> {
        instructions::withdraw_fees::withdraw_fees_handler(ctx)
    }

    pub fn mark_stale(ctx: Context<MarkStale>) -> Result<()> {
        instructions::stale::mark_stale_handler(ctx)
    }

    pub fn admin_resolve_stale(ctx: Context<AdminResolveStale>, yes_wins: bool) -> Result<()> {
        instructions::stale::admin_resolve_stale_handler(ctx, yes_wins)
    }
}
