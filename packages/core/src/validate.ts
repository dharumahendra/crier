import {
  CONFIG_DEFAULTS,
  FEEDS,
  MAX_CALL_DURATION_SECS,
  MIN_CALL_DURATION_SECS,
  MIN_INITIAL_LIQUIDITY_USDC,
  type AssetSymbol,
} from "./constants";
import type { Direction } from "./fairPrice";

/** Slack between building a tx and it landing, so on-chain checks still pass. */
export const END_SAFETY_SECS = 60;
export const PRICE_AGE_SAFETY_SECS = 30;
export const MAX_NAME_BYTES = 32;

export interface CallInput {
  asset: AssetSymbol;
  direction: Direction;
  /** Target price in USD. */
  target: number;
  endTs: number;
  liquidityUsdc: number;
  /** Current sponsor feed price in USD and its publish time. */
  spot: number;
  pricePublishTime: number;
  now: number;
  name?: string;
}

export type CallInputError = {
  field: "asset" | "target" | "endTs" | "liquidityUsdc" | "price" | "name";
  code:
    | "asset_not_allowed"
    | "invalid_target"
    | "target_out_of_band"
    | "end_too_soon"
    | "end_too_far"
    | "liquidity_too_low"
    | "stale_price"
    | "name_empty"
    | "name_too_long";
  message: string;
};

export type ValidationResult = { ok: true } | { ok: false; errors: CallInputError[] };

/** Off-chain mirror of the create_call checks (programs/crier), used by the form and the relayer. */
export function validateCallInput(i: CallInput): ValidationResult {
  const errors: CallInputError[] = [];
  if (!(i.asset in FEEDS)) {
    errors.push({ field: "asset", code: "asset_not_allowed", message: "Only SOL and BTC calls are supported." });
  }
  if (!(i.target > 0)) {
    errors.push({ field: "target", code: "invalid_target", message: "Target must be a positive price." });
  } else if (i.target > i.spot * 1.5 || i.target < i.spot * 0.5) {
    errors.push({ field: "target", code: "target_out_of_band", message: "Target must be within ±50% of the current price." });
  }
  const duration = i.endTs - i.now;
  if (duration < MIN_CALL_DURATION_SECS + END_SAFETY_SECS) {
    errors.push({ field: "endTs", code: "end_too_soon", message: "Expiry must be at least 16 minutes away." });
  } else if (duration > MAX_CALL_DURATION_SECS) {
    errors.push({ field: "endTs", code: "end_too_far", message: "Expiry must be within 30 days." });
  }
  if (!(i.liquidityUsdc >= MIN_INITIAL_LIQUIDITY_USDC)) {
    errors.push({
      field: "liquidityUsdc",
      code: "liquidity_too_low",
      message: `Initial liquidity must be at least ${MIN_INITIAL_LIQUIDITY_USDC} mUSDC.`,
    });
  }
  if (i.now - i.pricePublishTime > CONFIG_DEFAULTS.maxCreateAge - PRICE_AGE_SAFETY_SECS) {
    errors.push({ field: "price", code: "stale_price", message: "Price feed is stale; wait for the next Pyth update." });
  }
  if (i.name !== undefined) {
    const bytes = Buffer.byteLength(i.name, "utf8");
    if (bytes === 0) errors.push({ field: "name", code: "name_empty", message: "Market name is empty." });
    else if (bytes > MAX_NAME_BYTES) {
      errors.push({ field: "name", code: "name_too_long", message: `Market name must be at most ${MAX_NAME_BYTES} bytes.` });
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true };
}
