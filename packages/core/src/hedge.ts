import type { Direction } from "./fairPrice";

const SECONDS_PER_YEAR = 365 * 86_400;
const pdf = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);

export interface HedgeInput {
  spot: number;
  target: number;
  endTs: number;
  now: number;
  sigmaBps: number;
  direction: Direction;
  /** Tokens held (each pays 1 mUSDC if its side wins). */
  yes: number;
  no: number;
}

export interface Hedge {
  /** mUSDC the position gains per +1 USD in the asset (same model as the opening odds). */
  deltaUsdcPerUsd: number;
  /** Perp size that offsets it, in asset units: negative = short. */
  perpSize: number;
  /** Notional of that perp in USD. */
  notionalUsd: number;
}

/**
 * D4: perp size that neutralizes a Back/Fade position's price exposure right now,
 * under the driftless log-normal model behind initialPriceBps. Binary delta grows
 * sharply near expiry when spot is near target: the hedge must be re-sized.
 */
export function hedgeFor(p: HedgeInput): Hedge | null {
  const net = p.yes - p.no;
  if (!(p.spot > 0) || !(p.target > 0) || !(p.sigmaBps > 0) || net === 0 || p.endTs <= p.now) return null;
  const sigma = p.sigmaBps / 10_000;
  const sqrtTau = Math.sqrt((p.endTs - p.now) / SECONDS_PER_YEAR);
  const d = Math.log(p.spot / p.target) / (sigma * sqrtTau);
  const dAbove = pdf(d) / (p.spot * sigma * sqrtTau); // d P(S_T > K) / dS
  const deltaYes = p.direction === "above" ? dAbove : -dAbove;
  const deltaUsdcPerUsd = net * deltaYes;
  const perpSize = -deltaUsdcPerUsd;
  return { deltaUsdcPerUsd, perpSize, notionalUsd: Math.abs(perpSize) * p.spot };
}
