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
