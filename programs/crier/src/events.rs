use anchor_lang::prelude::*;

use crate::state::{Direction, Outcome};

#[event]
pub struct CallCreated {
    pub call: Pubkey,
    pub caller: Pubkey,
    pub pm_market: Pubkey,
    pub feed_id: [u8; 32],
    pub direction: Direction,
    pub target_price: i64,
    pub target_expo: i32,
    pub created_price: i64,
    pub created_expo: i32,
    pub end_ts: i64,
}

#[event]
pub struct CallResolved {
    pub call: Pubkey,
    pub caller: Pubkey,
    pub outcome: Outcome,
    pub resolved_price: i64,
    pub resolved_expo: i32,
    pub publish_time: i64,
    pub admin_resolved: bool,
}

#[event]
pub struct FeesWithdrawn {
    pub caller: Pubkey,
    pub to_caller: u64,
    pub to_treasury: u64,
}

#[event]
pub struct StakeAdded {
    pub call: Pubkey,
    pub caller: Pubkey,
    pub amount: u64,
    pub total: u64,
}

#[event]
pub struct StakeSettled {
    pub call: Pubkey,
    pub caller: Pubkey,
    pub amount: u64,
    /// true: back to the caller (won, or stale/admin-settled); false: to the treasury.
    pub returned: bool,
}

#[event]
pub struct CopyExecuted {
    pub vault: Pubkey,
    pub call: Pubkey,
    pub amount_in: u64,
    pub fade: bool,
}
