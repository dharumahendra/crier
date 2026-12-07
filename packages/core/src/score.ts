import type { CallView } from "./views";

/** Rates are hidden until a caller has this many settled calls. */
export const MIN_SETTLED_FOR_SCORE = 3;
const RECENT = 10;

export interface RecentResult {
  call: string;
  headline: string;
  endTs: number;
  result: "won" | "lost" | "stale";
}

export interface CallerScore {
  /** Calls settled by Pyth (admin-settled stale calls excluded, like the on-chain record). */
  settled: number;
  won: number;
  lost: number;
  hitRate: number | null;
  /**
   * Mean of (outcome - opening fair YES price) in points: how much more often the
   * caller is right than the market expected when the call opened.
   */
  edgePts: number | null;
  /** Wins on calls the market priced under 50% when they opened. */
  contrarian: number;
  /** Newest first: settled and stale calls. */
  recent: RecentResult[];
}

/** "+18", "−10", "0" (never "−0"), "–" when hidden. */
export function formatEdge(pts: number | null): string {
  if (pts === null) return "–";
  const r = Math.round(pts);
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "0";
}

export function callerScore(caller: string, calls: CallView[]): CallerScore {
  const mine = calls.filter((c) => c.caller === caller && !c.adminResolved);
  const settled = mine.filter((c) => c.phase === "resolved" && c.outcome !== "pending");
  const won = settled.filter((c) => c.outcome === "yes");
  const edgeSum = settled.reduce((s, c) => s + (c.outcome === "yes" ? 1 : 0) - c.initialPriceBps / 10_000, 0);
  const enough = settled.length >= MIN_SETTLED_FOR_SCORE;
  const recent = mine
    .filter((c) => c.phase === "stale" || settled.includes(c))
    .sort((a, b) => b.endTs - a.endTs)
    .slice(0, RECENT)
    .map(
      (c): RecentResult => ({
        call: c.address,
        headline: c.headline,
        endTs: c.endTs,
        result: c.phase === "stale" ? "stale" : c.outcome === "yes" ? "won" : "lost",
      }),
    );
  return {
    settled: settled.length,
    won: won.length,
    lost: settled.length - won.length,
    hitRate: enough ? won.length / settled.length : null,
    edgePts: enough ? (edgeSum / settled.length) * 100 : null,
    contrarian: won.filter((c) => c.initialPriceBps < 5000).length,
    recent,
  };
}
