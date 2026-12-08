import type { CallView } from "@crier/core";

const SWAP_FEE = 0.02;

export interface CopySim {
  pnl: number;
  spent: number;
  calls: number;
  /** One bar per settled call, oldest first. */
  bars: { call: string; headline: string; pnl: number }[];
}

/**
 * Page 04 "If you had copied": Back `perCall` mUSDC on each of the caller's
 * Pyth-settled calls at its opening odds, after the 2% swap fee. No price
 * impact, so it is an off-chain estimate, not a record.
 */
export function simulateCopy(calls: CallView[], { perCall, since }: { perCall: number; since: number }): CopySim {
  const settled = calls
    .filter((c) => c.phase === "resolved" && !c.adminResolved && c.outcome !== "pending" && c.endTs >= since && c.initialPriceBps > 0)
    .sort((a, b) => a.endTs - b.endTs);
  const bars = settled.map((c) => {
    const tokens = (perCall * (1 - SWAP_FEE)) / (c.initialPriceBps / 10_000);
    return { call: c.address, headline: c.headline, pnl: c.outcome === "yes" ? tokens - perCall : -perCall };
  });
  return { pnl: bars.reduce((a, b) => a + b.pnl, 0), spent: bars.length * perCall, calls: bars.length, bars };
}
