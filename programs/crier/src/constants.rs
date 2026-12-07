/// Seed of the caller authority PDA: `["authority", caller]`.
/// The PDA holds no data and stays owned by the System Program, because
/// pm-AMM's `initialize_market` uses the authority as the rent payer.
pub const AUTHORITY_SEED: &[u8] = b"authority";
pub const CONFIG_SEED: &[u8] = b"config";
pub const PROFILE_SEED: &[u8] = b"profile";
pub const CALL_SEED: &[u8] = b"call";

/// Call duration bounds (FR-04).
pub const MIN_CALL_DURATION_SECS: i64 = 15 * 60;
pub const MAX_CALL_DURATION_SECS: i64 = 30 * 24 * 60 * 60;

/// Account sizes created (and paid by the authority) inside `initialize_market`.
pub const PM_MARKET_LEN: usize = 443;
pub const SPL_MINT_LEN: usize = 82;
pub const SPL_TOKEN_ACCOUNT_LEN: usize = 165;
/// Metaplex `MAX_METADATA_LEN`; upper bound for each YES/NO metadata account.
pub const METAPLEX_METADATA_MAX_LEN: usize = 679;
/// Metaplex protocol fee charged to the payer on each `CreateMetadataAccountV3`.
/// Observed in LiteSVM against the devnet binary: one metadata create draws
/// 15_115_600 lamports = rent(607 B) 5_115_600 + 10_000_000 fee.
pub const METAPLEX_CREATE_FEE_LAMPORTS: u64 = 10_000_000;

/// B1 stage 2: stake escrow per call. `["stake", call]` holds the record,
/// `["stake_vault", call]` the locked mUSDC (authority = the stake PDA).
pub const STAKE_SEED: &[u8] = b"stake";
pub const STAKE_VAULT_SEED: &[u8] = b"stake_vault";
/// A stake counts as conviction only when placed right after the call is made.
pub const STAKE_WINDOW_SECS: i64 = 10 * 60;

/// D2: copy-back. `["copy", follower, caller]` holds the rules; the data-less,
/// System-owned `["copy_trader", vault]` PDA signs pm-AMM swaps and owns the tokens.
pub const COPY_SEED: &[u8] = b"copy";
pub const COPY_TRADER_SEED: &[u8] = b"copy_trader";
pub const COPY_POS_SEED: &[u8] = b"copy_pos";
/// Copies run only this soon after the call opens (the opening price is the reference).
pub const COPY_WINDOW_SECS: i64 = 10 * 60;
/// Hard cap on open copied positions per vault.
pub const COPY_MAX_OPEN: u8 = 3;
/// Max average-price slippage vs the call's opening price, in bps. Measured on a\n/// 100 mUSDC market: Back 5 mUSDC = 4.3%, Fade 10 mUSDC = 2.5% (price impact).
pub const COPY_SLIPPAGE_BPS: u64 = 500;
/// pm-AMM swap fee on the USDC leg (2%), in bps.
pub const PM_SWAP_FEE_BPS: u64 = 200;
