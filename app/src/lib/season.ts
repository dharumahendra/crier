import { callerScore, MIN_SETTLED_FOR_SCORE, type CallView, type Flow } from "@crier/core";

/** D1: a season is one UTC week, Monday 00:00 to the next Monday. */
export interface Season {
  /** Monday's date, e.g. "2026-12-07". */
  id: string;
  start: number;
  end: number;
}

const DAY = 86_400;
export const MIN_TRADES = 3;
export const PODIUM_PRIZES = [500, 250, 100];

export function seasonOf(ts: number): Season {
  const day = Math.floor(ts / DAY);
  const weekday = (day + 3) % 7; // 1970-01-01 was a Thursday: Monday = 0
  const start = (day - weekday) * DAY;
  return { id: new Date(start * 1000).toISOString().slice(0, 10), start, end: start + 7 * DAY };
}

/** Season 01 is the week of 2026-11-30, the first week Crier had calls on devnet. */
const FIRST_SEASON_START = Date.UTC(2026, 10, 30) / 1000;
export const seasonNumber = (s: Season) => Math.floor((s.start - FIRST_SEASON_START) / (7 * DAY)) + 1;
export const seasonLabel = (s: Season) => `Season ${String(seasonNumber(s)).padStart(2, "0")}`;
export const PRIZE_POOL = PODIUM_PRIZES.reduce((a, b) => a + b, 0);

const inSeason =(c: CallView, s: Season) => c.phase === "resolved" && !c.adminResolved && c.endTs >= s.start && c.endTs < s.end;

export interface CallerRow {
  caller: string;
  settled: number;
  won: number;
  edgePts: number;
  contrarian: number;
}

/** Callers by edge over the market on calls settled this season (min 3 settled). */
export function rankCallers(calls: CallView[], s: Season): CallerRow[] {
  const mine = calls.filter((c) => inSeason(c, s));
  const callers = [...new Set(mine.map((c) => c.caller))];
  return callers
    .map((caller) => ({ caller, sc: callerScore(caller, mine) }))
    .filter(({ sc }) => sc.settled >= MIN_SETTLED_FOR_SCORE && sc.edgePts !== null)
    .map(({ caller, sc }) => ({ caller, settled: sc.settled, won: sc.won, edgePts: sc.edgePts!, contrarian: sc.contrarian }))
    .sort((a, b) => b.edgePts - a.edgePts || b.settled - a.settled || b.won - a.won);
}

export interface CallerDetail {
  /** Newest first, at most 8: settled (won/lost) and stale calls. */
  last: { call: string; headline: string; result: "won" | "lost" | "stale" }[];
  /** The season's least expected win: payout multiple 1 / opening price. */
  best: { call: string; headline: string; multiple: number } | null;
  settledThisSeason: number;
}

export function callerDetail(caller: string, calls: CallView[], s: Season): CallerDetail {
  const mine = calls.filter((c) => c.caller === caller && !c.adminResolved);
  const last = mine
    .filter((c) => c.phase === "stale" || (c.phase === "resolved" && c.outcome !== "pending"))
    .sort((a, b) => b.endTs - a.endTs)
    .slice(0, 8)
    .map((c) => ({ call: c.address, headline: c.headline, result: (c.phase === "stale" ? "stale" : c.outcome === "yes" ? "won" : "lost") as "won" | "lost" | "stale" }));
  const season = mine.filter((c) => inSeason(c, s));
  const bestWin = season.filter((c) => c.outcome === "yes").sort((a, b) => a.initialPriceBps - b.initialPriceBps)[0];
  return {
    last,
    best: bestWin
      ? { call: bestWin.address, headline: bestWin.headline, multiple: Math.round((10_000 / Math.max(1, bestWin.initialPriceBps)) * 10) / 10 }
      : null,
    settledThisSeason: season.length,
  };
}

/** Places gained (+) or lost (−) since a day ago; null when the caller was not ranked then or now. */
export function rankChange(caller: string, calls: CallView[], now: number): number | null {
  const s = seasonOf(now);
  const nowRank = rankCallers(calls, s).findIndex((r) => r.caller === caller);
  const before = rankCallers(
    calls.filter((c) => c.endTs < now - DAY),
    s,
  ).findIndex((r) => r.caller === caller);
  return nowRank < 0 || before < 0 ? null : before - nowRank;
}

export interface TraderRow {
  wallet: string;
  /** mUSDC: received (sells + claims) minus paid, on calls settled this season. */
  pnl: number;
  trades: number;
  calls: number;
}

/**
 * Traders by realized P&L on calls settled this season (min 3 swaps). Wins
 * count once claimed, which is one more on-chain trade, not a loophole.
 */
export function rankTraders(flows: (Flow & { wallet: string })[], calls: CallView[], s: Season, exclude: Set<string>): TraderRow[] {
  const markets = new Set(calls.filter((c) => inSeason(c, s)).map((c) => c.market));
  const by = new Map<string, { pnl: number; trades: number; calls: Set<string> }>();
  for (const f of flows) {
    if (!markets.has(f.market) || exclude.has(f.wallet)) continue;
    const r = by.get(f.wallet) ?? { pnl: 0, trades: 0, calls: new Set<string>() };
    r.pnl += f.usdcOut - f.usdcIn;
    if (f.kind === "swap") r.trades++;
    r.calls.add(f.market);
    by.set(f.wallet, r);
  }
  return [...by]
    .filter(([, r]) => r.trades >= MIN_TRADES)
    .map(([wallet, r]) => ({ wallet, pnl: Math.round(r.pnl * 100) / 100, trades: r.trades, calls: r.calls.size }))
    .sort((a, b) => b.pnl - a.pnl || b.trades - a.trades);
}
