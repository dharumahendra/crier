//! Pure price helpers: exponent normalization, outcome rule, Pyth update checks.

use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::{PriceUpdateV2, VerificationLevel};

use crate::errors::CrierError;
use crate::state::{Direction, FeedEntry, Outcome};

/// Largest exponent gap we scale across (10^30 still fits i128 for small values).
pub const MAX_EXPO_DIFF: u32 = 30;

/// Brings two fixed-point numbers `a * 10^a_expo` and `b * 10^b_expo` to the
/// smaller exponent, so they can be compared exactly. Checked arithmetic.
pub fn to_common_expo(a: i64, a_expo: i32, b: i64, b_expo: i32) -> Result<(i128, i128)> {
    let diff = (a_expo as i64 - b_expo as i64).unsigned_abs();
    require!(diff <= MAX_EXPO_DIFF as u64, CrierError::MathOverflow);
    let scale = 10i128
        .checked_pow(diff as u32)
        .ok_or(CrierError::MathOverflow)?;
    let (a, b) = (a as i128, b as i128);
    if a_expo > b_expo {
        Ok((a.checked_mul(scale).ok_or(CrierError::MathOverflow)?, b))
    } else {
        Ok((a, b.checked_mul(scale).ok_or(CrierError::MathOverflow)?))
    }
}

/// Resolution rule (spec §3.3). A tie (`price == target`) is a NO.
pub fn outcome(direction: Direction, price: i128, target: i128) -> Outcome {
    let yes = match direction {
        Direction::Above => price > target,
        Direction::Below => price < target,
    };
    if yes {
        Outcome::Yes
    } else {
        Outcome::No
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PriceView {
    pub price: i64,
    pub expo: i32,
    pub publish_time: i64,
}

/// Validates a sponsor `PriceUpdateV2` against an allowlisted feed:
/// feed id, then account address, then full verification.
/// (Owner == Pyth Receiver is enforced by `Account<PriceUpdateV2>`.)
pub fn read_price(
    update: &PriceUpdateV2,
    update_key: &Pubkey,
    entry: &FeedEntry,
) -> Result<PriceView> {
    require!(
        update.price_message.feed_id == entry.feed_id,
        CrierError::FeedMismatch
    );
    require_keys_eq!(*update_key, entry.price_account, CrierError::WrongPriceAccount);
    require!(
        update.verification_level == VerificationLevel::Full,
        CrierError::InsufficientVerification
    );
    Ok(PriceView {
        price: update.price_message.price,
        expo: update.price_message.exponent,
        publish_time: update.price_message.publish_time,
    })
}

/// B4: validates any fully verified `PriceUpdateV2` (posted by anyone through the
/// Pyth Receiver, e.g. a historical update) as *the* first Pyth price at or after
/// `end_ts`: `prev_publish_time < end_ts <= publish_time`. Exactly one Pythnet
/// update satisfies this, so the resolver has no choice of price.
pub fn read_first_price_after(update: &PriceUpdateV2, entry: &FeedEntry, end_ts: i64) -> Result<PriceView> {
    require!(update.price_message.feed_id == entry.feed_id, CrierError::FeedMismatch);
    require!(
        update.verification_level == VerificationLevel::Full,
        CrierError::InsufficientVerification
    );
    let m = &update.price_message;
    require!(m.prev_publish_time < end_ts && end_ts <= m.publish_time, CrierError::NotFirstPriceAfterEnd);
    Ok(PriceView { price: m.price, expo: m.exponent, publish_time: m.publish_time })
}

#[cfg(test)]
mod tests {
    use super::*;
    use pyth_solana_receiver_sdk::price_update::PriceFeedMessage;

    fn update(prev: i64, publish: i64, level: VerificationLevel) -> PriceUpdateV2 {
        PriceUpdateV2 {
            write_authority: Pubkey::default(),
            verification_level: level,
            price_message: PriceFeedMessage {
                feed_id: [1; 32],
                price: 7_100_000_000,
                conf: 1,
                exponent: -8,
                publish_time: publish,
                prev_publish_time: prev,
                ema_price: 0,
                ema_conf: 0,
            },
            posted_slot: 0,
        }
    }

    fn entry() -> FeedEntry {
        FeedEntry { feed_id: [1; 32], symbol: [0; 8], price_account: Pubkey::default(), sigma_bps: 1, max_publish_delay: 75 }
    }

    #[test]
    fn first_price_after_end_is_unique() {
        let e = entry();
        // the update straddling end_ts = 1000
        assert_eq!(read_first_price_after(&update(999, 1000, VerificationLevel::Full), &e, 1000).unwrap().publish_time, 1000);
        assert!(read_first_price_after(&update(998, 1003, VerificationLevel::Full), &e, 1000).is_ok());
        // an earlier update (before the deadline) and a later one (not the first) are refused
        assert!(read_first_price_after(&update(998, 999, VerificationLevel::Full), &e, 1000).is_err());
        assert!(read_first_price_after(&update(1000, 1001, VerificationLevel::Full), &e, 1000).is_err());
        assert!(read_first_price_after(&update(1001, 1002, VerificationLevel::Full), &e, 1000).is_err());
        // partial verification and other feeds are refused
        assert!(read_first_price_after(&update(999, 1000, VerificationLevel::Partial { num_signatures: 13 }), &e, 1000).is_err());
        let mut other = update(999, 1000, VerificationLevel::Full);
        other.price_message.feed_id = [2; 32];
        assert!(read_first_price_after(&other, &e, 1000).is_err());
    }

    #[test]
    fn same_expo_is_identity() {
        assert_eq!(to_common_expo(7000, -2, 6900, -2).unwrap(), (7000, 6900));
    }

    #[test]
    fn different_expo_scales_the_coarser_side() {
        // target 70.00 (expo -2) vs Pyth 70.00000001 (expo -8)
        let (t, p) = to_common_expo(7000, -2, 7_000_000_001, -8).unwrap();
        assert_eq!(t, 7_000_000_000);
        assert_eq!(p, 7_000_000_001);
        assert_eq!(outcome(Direction::Above, p, t), Outcome::Yes); // TC-P21
        let (p2, t2) = to_common_expo(7_000_000_001, -8, 7000, -2).unwrap();
        assert_eq!((p2, t2), (7_000_000_001, 7_000_000_000));
    }

    #[test]
    fn extreme_values_overflow_instead_of_wrapping() {
        assert!(to_common_expo(i64::MAX, 0, 1, -30).is_err());
        assert!(to_common_expo(1, 0, 1, -31).is_err()); // gap too large
        assert!(to_common_expo(i64::MIN, 0, 1, -20).is_err()); // 9.2e38 > i128::MAX (1.7e38)
        assert!(to_common_expo(i64::MIN, 0, 1, -19).is_ok()); // 9.2e37 fits
    }

    #[test]
    fn outcome_rules() {
        assert_eq!(outcome(Direction::Above, 71, 70), Outcome::Yes); // TC-P11
        assert_eq!(outcome(Direction::Above, 69, 70), Outcome::No); // TC-P12
        assert_eq!(outcome(Direction::Above, 70, 70), Outcome::No); // TC-P13 tie = NO
        assert_eq!(outcome(Direction::Below, 59, 60), Outcome::Yes); // TC-P14
        assert_eq!(outcome(Direction::Below, 60, 60), Outcome::No);
        assert_eq!(outcome(Direction::Below, 61, 60), Outcome::No);
    }
}
