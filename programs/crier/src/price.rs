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

#[cfg(test)]
mod tests {
    use super::*;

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
