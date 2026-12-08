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
    /// B3: the only wallet besides a vault's follower that may run `copy_execute`
    /// (set by `set_keeper`). Appended last: older Config accounts have spare
    /// zeroed space here, since `feeds` is far below MAX_FEEDS.
    pub keeper: Pubkey,
    /// B8: when true, `resolve_call` (sponsor feed, any price inside the window,
    /// so the resolver can pick between updates) is refused and only
    /// `resolve_call_exact` (the unique first price after end_ts) settles calls.
    pub exact_only: bool,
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

/// B1 stage 2: mUSDC a caller locked on its own call until it settles.
#[account]
#[derive(InitSpace)]
pub struct Stake {
    pub call: Pubkey,
    pub caller: Pubkey,
    pub amount: u64,
    pub created_ts: i64,
    pub bump: u8,
    pub vault_bump: u8,
}

/// D2: a follower's standing order to back (or fade) every new call of one caller.
#[account]
#[derive(InitSpace)]
pub struct CopyVault {
    pub follower: Pubkey,
    pub caller: Pubkey,
    /// mUSDC (raw) spent on each copied call.
    pub amount_per_call: u64,
    /// 1..=COPY_MAX_OPEN copied positions not yet settled.
    pub max_open: u8,
    pub open: u8,
    /// false = Back (buy YES), true = Fade (buy NO).
    pub fade: bool,
    pub active: bool,
    pub executed: u32,
    pub bump: u8,
    pub trader_bump: u8,
}

/// D2: one copied call; its existence stops a second execution for the same call.
#[account]
#[derive(InitSpace)]
pub struct CopyPosition {
    pub vault: Pubkey,
    pub call: Pubkey,
    pub market: Pubkey,
    /// Paid the rent of this record and the trader's YES/NO accounts; refunded at settle.
    pub payer: Pubkey,
    pub amount_in: u64,
    pub created_ts: i64,
    pub bump: u8,
}
