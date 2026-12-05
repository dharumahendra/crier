use anchor_lang::prelude::*;

pub const MAX_FEEDS: usize = 16;

/// One allowlisted Pyth feed and the sponsor `PriceUpdateV2` account that carries it.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, PartialEq, Eq, Debug, InitSpace)]
pub struct FeedEntry {
    pub feed_id: [u8; 32],
    /// ASCII, zero padded (e.g. "SOL").
    pub symbol: [u8; 8],
    /// Sponsor price feed account (owned by the Pyth Receiver).
    pub price_account: Pubkey,
    /// Annualized volatility in bps, used off-chain for the fair initial price.
    pub sigma_bps: u32,
    /// Resolution window length after `end_ts`, in seconds.
    pub max_publish_delay: i64,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub treasury: Pubkey,
    /// Collateral mint every Crier market must use (mUSDC on devnet).
    pub collateral_mint: Pubkey,
    /// Treasury share of creator fees, in bps (2000 = 20%).
    pub fee_split_bps: u16,
    /// Max age of the Pyth price used at call creation, in seconds.
    pub max_create_age: i64,
    /// Seconds after `end_ts` without a valid update before a call can be marked Stale.
    pub void_after: i64,
    pub max_open_calls: u16,
    #[max_len(MAX_FEEDS)]
    pub feeds: Vec<FeedEntry>,
    pub bump: u8,
}

impl Config {
    pub fn feed(&self, feed_id: &[u8; 32]) -> Option<&FeedEntry> {
        self.feeds.iter().find(|f| &f.feed_id == feed_id)
    }
}

#[account]
#[derive(InitSpace)]
pub struct CallerProfile {
    pub caller: Pubkey,
    pub calls_total: u32,
    pub calls_won: u32,
    pub calls_lost: u32,
    /// Stale calls settled by the admin; not counted as won or lost.
    pub calls_admin_resolved: u32,
    pub open_calls: u16,
    pub fees_withdrawn: u64,
    pub created_ts: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Direction {
    Above,
    Below,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum CallStatus {
    Open,
    Resolved,
    Stale,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Outcome {
    Pending,
    /// The call was right (YES wins).
    Yes,
    /// The call was wrong (NO wins).
    No,
}

#[account]
#[derive(InitSpace)]
pub struct Call {
    pub caller: Pubkey,
    pub pm_market: Pubkey,
    pub market_id: u64,
    pub feed_id: [u8; 32],
    pub direction: Direction,
    pub target_price: i64,
    pub target_expo: i32,
    pub created_price: i64,
    pub created_expo: i32,
    pub created_publish_time: i64,
    pub created_ts: i64,
    pub end_ts: i64,
    pub initial_price_bps: u16,
    pub status: CallStatus,
    pub outcome: Outcome,
    pub resolved_price: i64,
    pub resolved_expo: i32,
    pub resolved_publish_time: i64,
    pub admin_resolved: bool,
    pub thesis_hash: [u8; 32],
    pub bump: u8,
}
