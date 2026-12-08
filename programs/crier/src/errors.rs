use anchor_lang::prelude::*;

#[error_code]
pub enum CrierError {
    #[msg("Pyth price is too old")]
    StalePrice,
    #[msg("Feed is not in the allowlist")]
    FeedNotAllowed,
    #[msg("Price account is not the configured sponsor feed account")]
    WrongPriceAccount,
    #[msg("Expiry is too soon (min 15 minutes)")]
    EndTooSoon,
    #[msg("Expiry is too far (max 30 days)")]
    EndTooFar,
    #[msg("Target must be within +/-50% of the current price")]
    TargetOutOfBand,
    #[msg("Too many open calls for this caller")]
    TooManyOpenCalls,
    #[msg("Initial price is out of range or inconsistent with the call")]
    BadInitialPrice,
    #[msg("Call has not expired yet")]
    NotExpired,
    #[msg("Call is already resolved")]
    AlreadyResolved,
    #[msg("Price update is for a different feed")]
    FeedMismatch,
    #[msg("Price update is outside the resolution window")]
    OutsideWindow,
    #[msg("Price update is not fully verified")]
    InsufficientVerification,
    #[msg("Call is not stale")]
    NotStale,
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Invalid config")]
    InvalidConfig,
    #[msg("Wrong collateral mint")]
    WrongCollateralMint,
    #[msg("Call is stale; use the stale path")]
    CallStale,
    #[msg("No fees to withdraw")]
    NoFees,
    #[msg("Target price must be positive")]
    InvalidTarget,
    #[msg("Amount must be positive")]
    ZeroAmount,
    #[msg("Stake window closed (first 10 minutes of the call)")]
    StakeWindowClosed,
    #[msg("Call is not settled yet")]
    NotSettled,
    #[msg("Copy window closed (first 10 minutes of the call)")]
    CopyWindowClosed,
    #[msg("Copy vault is paused")]
    CopyPaused,
    #[msg("Too many open copied positions")]
    CopyTooManyOpen,
    #[msg("Invalid copy settings")]
    BadCopySettings,
    #[msg("Copy vault still has open positions")]
    CopyStillOpen,
    #[msg("Call belongs to another caller")]
    WrongCaller,
    #[msg("Price update is not the first Pyth price at or after the call's end")]
    NotFirstPriceAfterEnd,
    #[msg("Only the keeper or the vault's follower can execute a copy")]
    NotCopyExecutor,
    #[msg("Only resolve_call_exact settles calls (exact_only is on)")]
    ExactResolutionOnly,
}
