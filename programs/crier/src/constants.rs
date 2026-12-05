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
