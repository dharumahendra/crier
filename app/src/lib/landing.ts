import type { LedgerRow } from "./ledger";

/** Share of each trade that reaches the caller: pm-AMM's 1% creator fee, 80% after the treasury split. */
export const CALLER_FEE_SHARE = 0.01 * 0.8;
export const FEE_DAYS = 14;
const RECENT_PER_CALLER = 3;

export interface CallActivity {
  volume: number;
  trades: number;
}

export interface CallerTrade {
  signature: string;
  call: string;
  trader: string;
  side: "back" | "fade";
  label: string;
  usdc: number;
  toCaller: number;
  blockTime: number | null;
}

export interface LandingDto {
  perCall: Record<string, CallActivity>;
  thesis: Record<string, string>;
  /** Newest trades on each caller's calls, newest first. */
  recentByCaller: Record<string, CallerTrade[]>;
  /** mUSDC to the caller per UTC day, oldest first, the last entry being today. */
  feesByCaller: Record<string, number[]>;
}

const sideOf = (label: string): "back" | "fade" => (/NO|Fade/.test(label) ? "fade" : "back");

export function buildLanding(
  rows: LedgerRow[],
  calls: { address: string; caller: string }[],
  thesis: Record<string, string>,
  now: number,
): LandingDto {
  const callerOf = new Map(calls.map((c) => [c.address, c.caller]));
  const today = Math.floor(now / 86_400);
  const perCall: LandingDto["perCall"] = {};
  const recentByCaller: LandingDto["recentByCaller"] = {};
  const feesByCaller: LandingDto["feesByCaller"] = {};
  // Ledger rows are newest first, so the first rows per caller are the recent ones.
  for (const r of rows) {
    const a = (perCall[r.call] ??= { volume: 0, trades: 0 });
    a.volume += Math.abs(r.usdc);
    a.trades++;
    const caller = callerOf.get(r.call);
    if (!caller) continue;
    const fee = Math.abs(r.usdc) * CALLER_FEE_SHARE;
    const list = (recentByCaller[caller] ??= []);
    if (list.length < RECENT_PER_CALLER) {
      list.push({
        signature: r.signature,
        call: r.call,
        trader: r.follower ?? r.trader,
        side: sideOf(r.label),
        label: r.label,
        usdc: Math.abs(r.usdc),
        toCaller: fee,
        blockTime: r.blockTime,
      });
    }
    if (r.blockTime !== null) {
      const back = today - Math.floor(r.blockTime / 86_400);
      if (back >= 0 && back < FEE_DAYS) {
        const days = (feesByCaller[caller] ??= Array(FEE_DAYS).fill(0));
        days[FEE_DAYS - 1 - back] += fee;
      }
    }
  }
  for (const a of Object.values(perCall)) a.volume = Math.round(a.volume * 100) / 100;
  return { perCall, thesis, recentByCaller, feesByCaller };
}
