import { PublicKey } from "@solana/web3.js";

/** Devnet only. Crier never targets mainnet (see README disclaimer). */
export const CLUSTER = "devnet" as const;
export const DEFAULT_RPC_URL = "https://api.devnet.solana.com";

export const CRIER_PROGRAM_ID = new PublicKey("H4LQaHTtecbi9vJ5MCuEb4ZKJqfZFcsKGsP9utXgSd8r");
export const PM_AMM_PROGRAM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const METAPLEX_PROGRAM_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
export const PYTH_RECEIVER_PROGRAM_ID = new PublicKey("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ");
export const PM_AMM_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");

/** pm-AMM devnet mock USDC (6 decimals). */
export const MUSDC_MINT = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const MUSDC_DECIMALS = 6;

export const SEEDS = {
  authority: "authority",
  config: "config",
  profile: "profile",
  call: "call",
} as const;

export type AssetSymbol = "SOL" | "BTC";

export interface FeedInfo {
  symbol: AssetSymbol;
  /** Pyth feed id (hex, no 0x). */
  feedId: string;
  /** Sponsor PriceUpdateV2 account owned by the Pyth Receiver. */
  priceAccount: PublicKey;
  /** Max seconds after end_ts a price may be published and still resolve. */
  maxPublishDelay: number;
  /**
   * Annualized volatility in bps used for the fair initial price.
   * 30-day realized vol from Coinbase daily closes, 2026-11-05..2026-12-05.
   */
  sigmaBps: number;
  /** Phoenix perp symbol for the "Follow on Phoenix" link. */
  phoenixSymbol: string;
}

/**
 * MVP assets: only SOL and BTC sponsor feeds update often enough on devnet
 * (SOL ~40 s, BTC ~60-100 s). Windows are verified in docs/setup.md.
 */
export const FEEDS: Record<AssetSymbol, FeedInfo> = {
  SOL: {
    symbol: "SOL",
    feedId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
    priceAccount: new PublicKey("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE"),
    maxPublishDelay: 75,
    sigmaBps: 8367,
    phoenixSymbol: "SOL",
  },
  BTC: {
    symbol: "BTC",
    feedId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    priceAccount: new PublicKey("4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo"),
    maxPublishDelay: 150,
    sigmaBps: 7803,
    phoenixSymbol: "BTC",
  },
};

/** Default on-chain Config values (spec §4.2). */
export const CONFIG_DEFAULTS = {
  feeSplitBps: 2000,
  maxCreateAge: 180,
  voidAfter: 86_400,
  maxOpenCalls: 10,
} as const;

export const MIN_CALL_DURATION_SECS = 15 * 60;
export const MAX_CALL_DURATION_SECS = 30 * 24 * 60 * 60;
export const MIN_INITIAL_LIQUIDITY_USDC = 50;

export function feedIdBytes(hex: string): number[] {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error(`bad feed id: ${hex}`);
  return Array.from(Buffer.from(hex, "hex"));
}

/** Zero-padded 8-byte symbol, as stored in FeedEntry.symbol. */
export function symbolBytes(symbol: string): number[] {
  const b = Buffer.alloc(8);
  if (Buffer.byteLength(symbol, "utf8") > 8) throw new Error(`symbol too long: ${symbol}`);
  b.write(symbol, "utf8");
  return Array.from(b);
}
