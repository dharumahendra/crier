export type Direction = "above" | "below";

const SECONDS_PER_YEAR = 365 * 86_400;
export const MIN_INITIAL_BPS = 300;
export const MAX_INITIAL_BPS = 9700;

/** Standard normal CDF (Abramowitz-Stegun 7.1.26 erf, |err| < 1.5e-7). */
export function normCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

export interface FairPriceInput {
  spot: number;
  target: number;
  endTs: number;
  now: number;
  /** Annualized volatility in bps (FeedEntry.sigma_bps). */
  sigmaBps: number;
  direction: Direction;
}

/**
 * Fair YES price in bps for "price is above/below target at endTs" under a
 * driftless log-normal model: Phi(ln(S/K) / (sigma * sqrt(tau))).
 * Clamped to 300..9700, and always consistent with the on-chain sanity rule:
 * YES currently winning => >= 5000, YES currently losing => <= 5000.
 */
export function initialPriceBps({ spot, target, endTs, now, sigmaBps, direction }: FairPriceInput): number {
  if (!(spot > 0) || !(target > 0) || !(sigmaBps > 0)) throw new Error("spot, target and sigma must be > 0");
  const tau = Math.max(endTs - now, 1) / SECONDS_PER_YEAR;
  const d = Math.log(spot / target) / ((sigmaBps / 10_000) * Math.sqrt(tau));
  const pAbove = normCdf(d);
  const p = direction === "above" ? pAbove : 1 - pAbove;
  let bps = Math.round(p * 10_000);
  bps = Math.min(MAX_INITIAL_BPS, Math.max(MIN_INITIAL_BPS, bps));

  // Guard rounding at the 50% boundary so the on-chain rule never rejects it.
  const yesWinning = direction === "above" ? spot > target : spot < target;
  const yesLosing = direction === "above" ? spot < target : spot > target;
  if (yesWinning && bps < 5000) bps = 5000;
  if (yesLosing && bps > 5000) bps = 5000;
  return bps;
}
