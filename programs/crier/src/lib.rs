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

    pub fn set_keeper(ctx: Context<UpdateConfig>, keeper: Pubkey) -> Result<()> {
        instructions::config::set_keeper_handler(ctx, keeper)
    }

    pub fn set_exact_only(ctx: Context<UpdateConfig>, exact_only: bool) -> Result<()> {
        instructions::config::set_exact_only_handler(ctx, exact_only)
    }

    /// B4: permissionless, from the first Pyth price at or after `end_ts`; also settles Stale calls.
    pub fn resolve_call_exact(ctx: Context<ResolveCallExact>) -> Result<()> {
        instructions::resolve_call::resolve_call_exact_handler(ctx)
    }

    pub fn mark_stale(ctx: Context<MarkStale>) -> Result<()> {
        instructions::stale::mark_stale_handler(ctx)
    }

    pub fn stake_on_call(ctx: Context<StakeOnCall>, amount: u64) -> Result<()> {
        instructions::stake::stake_on_call_handler(ctx, amount)
    }

    pub fn settle_stake(ctx: Context<SettleStake>) -> Result<()> {
        instructions::stake::settle_stake_handler(ctx)
    }

    pub fn copy_open(ctx: Context<CopyOpen>, amount_per_call: u64, max_open: u8, fade: bool, deposit: u64) -> Result<()> {
        instructions::copy::copy_open_handler(ctx, amount_per_call, max_open, fade, deposit)
    }

    pub fn copy_update(ctx: Context<CopyUpdate>, amount_per_call: u64, max_open: u8, fade: bool, active: bool) -> Result<()> {
        instructions::copy::copy_update_handler(ctx, amount_per_call, max_open, fade, active)
    }

    pub fn copy_deposit(ctx: Context<CopyFunds>, amount: u64) -> Result<()> {
        instructions::copy::copy_deposit_handler(ctx, amount)
    }

    pub fn copy_withdraw(ctx: Context<CopyFunds>, amount: u64) -> Result<()> {
        instructions::copy::copy_withdraw_handler(ctx, amount)
    }

    pub fn copy_close(ctx: Context<CopyClose>) -> Result<()> {
        instructions::copy::copy_close_handler(ctx)
    }

    pub fn copy_execute(ctx: Context<CopyExecute>, min_output: u64) -> Result<()> {
        instructions::copy::copy_execute_handler(ctx, min_output)
    }

    pub fn copy_settle(ctx: Context<CopySettle>) -> Result<()> {
        instructions::copy::copy_settle_handler(ctx)
    }
}
