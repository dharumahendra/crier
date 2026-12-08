use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CrierError;
use crate::state::{Config, FeedEntry, MAX_FEEDS};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct ConfigParams {
    pub treasury: Pubkey,
    pub collateral_mint: Pubkey,
    pub fee_split_bps: u16,
    pub max_create_age: i64,
    pub void_after: i64,
    pub max_open_calls: u16,
    pub feeds: Vec<FeedEntry>,
}

impl ConfigParams {
    pub fn validate(&self) -> Result<()> {
        require!(self.fee_split_bps <= 10_000, CrierError::InvalidConfig);
        require!(self.max_create_age > 0, CrierError::InvalidConfig);
        require!(self.void_after > 0, CrierError::InvalidConfig);
        require!(self.max_open_calls > 0, CrierError::InvalidConfig);
        require!(self.feeds.len() <= MAX_FEEDS, CrierError::InvalidConfig);
        for (i, f) in self.feeds.iter().enumerate() {
            require!(f.max_publish_delay > 0, CrierError::InvalidConfig);
            require!(f.sigma_bps > 0, CrierError::InvalidConfig);
            require!(
                self.feeds[..i].iter().all(|g| g.feed_id != f.feed_id),
                CrierError::InvalidConfig
            );
        }
        Ok(())
    }

    fn apply(&self, cfg: &mut Config) {
        cfg.treasury = self.treasury;
        cfg.collateral_mint = self.collateral_mint;
        cfg.fee_split_bps = self.fee_split_bps;
        cfg.max_create_age = self.max_create_age;
        cfg.void_after = self.void_after;
        cfg.max_open_calls = self.max_open_calls;
        cfg.feeds = self.feeds.clone();
    }
}

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Box<Account<'info, Config>>,

    pub system_program: Program<'info, System>,
}

/// One-time init; the signer becomes admin. Run right after deploy and verify
/// `config.admin` in the deploy script (devnet front-running risk accepted).
pub fn init_config_handler(ctx: Context<InitConfig>, params: ConfigParams) -> Result<()> {
    params.validate()?;
    let cfg = &mut ctx.accounts.config;
    cfg.admin = ctx.accounts.admin.key();
    cfg.bump = ctx.bumps.config;
    params.apply(cfg);
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump,
        has_one = admin @ CrierError::Unauthorized,
    )]
    pub config: Box<Account<'info, Config>>,
}

pub fn update_config_handler(ctx: Context<UpdateConfig>, params: ConfigParams) -> Result<()> {
    params.validate()?;
    params.apply(&mut ctx.accounts.config);
    Ok(())
}

/// B3: names the keeper wallet allowed to execute copies (Pubkey::default() = followers only).
pub fn set_keeper_handler(ctx: Context<UpdateConfig>, keeper: Pubkey) -> Result<()> {
    ctx.accounts.config.keeper = keeper;
    Ok(())
}

/// B8: switch resolution to the deterministic first-price proof only.
pub fn set_exact_only_handler(ctx: Context<UpdateConfig>, exact_only: bool) -> Result<()> {
    ctx.accounts.config.exact_only = exact_only;
    Ok(())
}
