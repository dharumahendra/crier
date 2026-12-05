import { BorshAccountsCoder, type Idl } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import { capitalPhi, estimateSwapOutput, i80f48ToNumber, phi } from "@pm-amm/sdk/math";
import pmAmmIdlJson from "./idl/pm_amm.json";
import { MUSDC_DECIMALS } from "./constants";

const pmCoder = new BorshAccountsCoder(pmAmmIdlJson as unknown as Idl);

/** pm-AMM swap fee on the USDC leg (2%). */
export const SWAP_FEE_BPS = 200;
export const DEFAULT_SLIPPAGE_BPS = 100;

export interface MarketState {
  authority: PublicKey;
  marketId: bigint;
  yesMint: PublicKey;
  noMint: PublicKey;
  endTs: number;
  /** L_0 and reserves as floats in raw (6 dp) units. */
  lZero: number;
  reserveYes: number;
  reserveNo: number;
  /** Reserves above are as of this time; swaps accrue to `now` first. */
  lastAccrualTs: number;
  totalLpShares: number;
  resolved: boolean;
  /** pm-AMM winning_side byte (meaningful once resolved). */
  winningSide: number;
  initialPriceBps: number;
}

export function decodeMarket(data: Buffer | Uint8Array): MarketState {
  const m = pmCoder.decode("Market", Buffer.from(data));
  return {
    authority: m.authority,
    marketId: BigInt(m.market_id.toString()),
    yesMint: m.yes_mint,
    noMint: m.no_mint,
    endTs: Number(m.end_ts.toString()),
    lZero: i80f48ToNumber(m.l_zero),
    reserveYes: i80f48ToNumber(m.reserve_yes),
    reserveNo: i80f48ToNumber(m.reserve_no),
    lastAccrualTs: Number(m.last_accrual_ts.toString()),
    totalLpShares: i80f48ToNumber(m.total_lp_shares),
    resolved: m.resolved,
    winningSide: m.winning_side,
    initialPriceBps: m.initial_price_bps,
  };
}

/** Effective liquidity L_eff = L_0 * sqrt(T - t). */
export function effectiveLiquidity(m: Pick<MarketState, "lZero" | "endTs">, at: number): number {
  return m.lZero * Math.sqrt(Math.max(m.endTs - at, 1));
}

// pm_math PRICE_LOWER_BOUND / PRICE_UPPER_BOUND equivalents for Phi_inv.
const P_MIN = 1e-4;
const P_MAX = 1 - 1e-4;

/** Inverse standard normal CDF (Acklam, |rel err| < 1.2e-9), accurate in the tails. */
export function normInv(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error("normInv domain");
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Paper eq. (5)/(6): reserves on the curve for price P at L_eff. */
export function reservesFromPrice(price: number, lEff: number): { x: number; y: number } {
  const u = normInv(price);
  const base = u * price + phi(u);
  return { x: lEff * (base - u), y: lEff * base };
}

/**
 * Mirror of pm-AMM `compute_accrual`: the price is read at L_eff(last_accrual_ts),
 * then reserves are re-placed on the curve at L_eff(now) with the same price.
 * Every swap does this first, so quotes must too.
 */
export function accrue(m: MarketState, now: number): MarketState & { price: number } {
  const tOld = m.endTs - m.lastAccrualTs;
  const clampedNow = Math.min(now, m.endTs);
  const lOld = effectiveLiquidity(m, m.lastAccrualTs);
  const price = Math.min(P_MAX, Math.max(P_MIN, capitalPhi((m.reserveNo - m.reserveYes) / lOld)));
  if (m.resolved || m.lZero === 0 || m.totalLpShares === 0 || clampedNow <= m.lastAccrualTs || tOld <= 0) {
    return { ...m, price };
  }
  if (m.endTs - clampedNow <= 0) return { ...m, reserveYes: 0, reserveNo: 0, lastAccrualTs: clampedNow, price };
  const { x, y } = reservesFromPrice(price, effectiveLiquidity(m, clampedNow));
  return { ...m, reserveYes: x, reserveNo: y, lastAccrualTs: clampedNow, price };
}

/** Current YES probability (0..1). NO = 1 - YES. */
export function yesPrice(m: MarketState, now: number): number {
  return accrue(m, now).price;
}

export type Side = "yes" | "no";

export interface BuyQuote {
  side: Side;
  amountInRaw: number;
  /** Tokens expected (raw, 6 dp); each pays 1 mUSDC if the side wins. */
  expectedOutRaw: number;
  minOutRaw: number;
  /** mUSDC paid per token, fee included. */
  avgPrice: number;
  priceBefore: number;
  priceAfter: number;
  priceImpact: number;
  /** Payout in mUSDC if the side wins. */
  payoutIfWin: number;
}

/**
 * Quote a USDC -> YES/NO buy. The 2% fee comes off the input, so the curve
 * sees 0.98 x amountIn (the SDK estimator is fee-unaware).
 */
export function quoteBuy(p: {
  market: MarketState;
  now: number;
  amountUsdc: number;
  side: Side;
  slippageBps?: number;
}): BuyQuote {
  const { market, now, amountUsdc, side } = p;
  const slippageBps = p.slippageBps ?? DEFAULT_SLIPPAGE_BPS;
  if (market.resolved || now >= market.endTs) throw new Error("market closed");
  if (!(amountUsdc > 0)) throw new Error("amount must be > 0");
  if (slippageBps < 0 || slippageBps >= 10_000) throw new Error("bad slippage");

  const amountInRaw = Math.round(amountUsdc * 10 ** MUSDC_DECIMALS);
  const m = accrue(market, now);
  const lEff = effectiveLiquidity(m, now);
  const pYes = m.price;
  const onCurve = (amountInRaw * (10_000 - SWAP_FEE_BPS)) / 10_000;
  const est = estimateSwapOutput(m.reserveYes, m.reserveNo, lEff, onCurve, side);
  const expectedOutRaw = Math.floor(est.output);
  if (!(expectedOutRaw > 0)) throw new Error("quote produced no output");
  return {
    side,
    amountInRaw,
    expectedOutRaw,
    minOutRaw: Math.floor((expectedOutRaw * (10_000 - slippageBps)) / 10_000),
    avgPrice: amountInRaw / expectedOutRaw,
    priceBefore: side === "yes" ? pYes : 1 - pYes,
    priceAfter: est.priceAfter,
    priceImpact: est.priceImpact,
    payoutIfWin: expectedOutRaw / 10 ** MUSDC_DECIMALS,
  };
}
