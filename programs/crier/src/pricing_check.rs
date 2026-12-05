//! Sanity checks on call parameters (spec §4.4, FR-05). Values are already
//! normalized to a common exponent.

use anchor_lang::prelude::*;

use crate::errors::CrierError;
use crate::state::Direction;

pub const MIN_INITIAL_PRICE_BPS: u16 = 300;
pub const MAX_INITIAL_PRICE_BPS: u16 = 9700;

/// The initial YES price (computed off-chain as Φ(d)) must be in [3%, 97%] and
/// on the right side of 50%: if YES is already winning at creation, P0 >= 50%;
/// if it is losing, P0 <= 50%. A target equal to spot is unconstrained.
pub fn validate_initial_price(bps: u16, direction: Direction, spot: i128, target: i128) -> Result<()> {
    require!(
        (MIN_INITIAL_PRICE_BPS..=MAX_INITIAL_PRICE_BPS).contains(&bps),
        CrierError::BadInitialPrice
    );
    if spot == target {
        return Ok(());
    }
    let yes_winning_now = match direction {
        Direction::Above => spot > target,
        Direction::Below => spot < target,
    };
    if yes_winning_now {
        require!(bps >= 5000, CrierError::BadInitialPrice);
    } else {
        require!(bps <= 5000, CrierError::BadInitialPrice);
    }
    Ok(())
}

/// Target must be within ±50% of spot (inclusive).
pub fn validate_target_band(spot: i128, target: i128) -> Result<()> {
    require!(target > 0, CrierError::InvalidTarget);
    require!(spot > 0, CrierError::TargetOutOfBand);
    let t100 = target.checked_mul(100).ok_or(CrierError::MathOverflow)?;
    let lo = spot.checked_mul(50).ok_or(CrierError::MathOverflow)?;
    let hi = spot.checked_mul(150).ok_or(CrierError::MathOverflow)?;
    require!(t100 >= lo && t100 <= hi, CrierError::TargetOutOfBand);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_price_range() {
        assert!(validate_initial_price(299, Direction::Above, 100, 100).is_err());
        assert!(validate_initial_price(9701, Direction::Above, 100, 100).is_err());
        assert!(validate_initial_price(300, Direction::Above, 100, 100).is_ok());
        assert!(validate_initial_price(9700, Direction::Above, 100, 100).is_ok());
    }

    #[test]
    fn initial_price_direction_consistency() {
        // Above, K > S: YES losing now -> P0 <= 50%
        assert!(validate_initial_price(4000, Direction::Above, 100, 110).is_ok());
        assert!(validate_initial_price(6000, Direction::Above, 100, 110).is_err());
        // Above, K < S: YES winning now -> P0 >= 50%
        assert!(validate_initial_price(6000, Direction::Above, 100, 90).is_ok());
        assert!(validate_initial_price(4000, Direction::Above, 100, 90).is_err());
        // Below, K > S: YES winning now -> P0 >= 50%
        assert!(validate_initial_price(6000, Direction::Below, 100, 110).is_ok());
        assert!(validate_initial_price(4000, Direction::Below, 100, 110).is_err());
        // Below, K < S: YES losing now -> P0 <= 50%
        assert!(validate_initial_price(4000, Direction::Below, 100, 90).is_ok());
        assert!(validate_initial_price(6000, Direction::Below, 100, 90).is_err());
        // exactly 50% is always consistent
        assert!(validate_initial_price(5000, Direction::Above, 100, 110).is_ok());
    }

    #[test]
    fn target_band() {
        assert!(validate_target_band(66, 200).is_err()); // TC-P07
        assert!(validate_target_band(100, 150).is_ok());
        assert!(validate_target_band(100, 151).is_err());
        assert!(validate_target_band(100, 50).is_ok());
        assert!(validate_target_band(100, 49).is_err());
        assert!(validate_target_band(100, 0).is_err());
        assert!(validate_target_band(100, -5).is_err());
    }
}
