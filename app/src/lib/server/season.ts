import "server-only";
import { cached } from "./cache";
import { getSnapshot } from "./chain";
import { getKv } from "./kv";
import { BUILDER_WALLETS, marketFlows } from "./activity";
import {
  callerDetail,
  rankCallers,
  rankChange,
  rankTraders,
  seasonOf,
  type CallerDetail,
  type CallerRow,
  type Season,
  type TraderRow,
} from "@/lib/season";

export interface SeasonDto {
  season: Season;
  callers: CallerRow[];
  traders: TraderRow[];
  updatedAt: number;
  /** Trades are still being indexed: trader standings may move. */
  partial: boolean;
  /** Frozen standings of the season before (null until one has ended with data). */
  previous: { season: Season; callers: CallerRow[]; traders: TraderRow[] } | null;
  /** Per ranked caller: last results, best win, places moved since a day ago. */
  details: Record<string, CallerDetail & { change: number | null }>;
}

async function standings(s: Season) {
  const snap = await getSnapshot();
  const markets = snap.calls.filter((c) => c.endTs >= s.start && c.endTs < s.end).map((c) => c.market);
  const { flows, complete } = await marketFlows(markets);
  return {
    standing: { season: s, callers: rankCallers(snap.calls, s).slice(0, 50), traders: rankTraders(flows, snap.calls, s, BUILDER_WALLETS).slice(0, 50) },
    complete,
  };
}

/** D1: current standings (cached 5 min); last week's are frozen in KV the first time they are read after it ends. */
export function getSeason(now = Math.floor(Date.now() / 1000)): Promise<SeasonDto> {
  return cached("season", 5 * 60_000, async () => {
    const cur = seasonOf(now);
    const prev = seasonOf(cur.start - 1);
    const kv = getKv();
    let previous = JSON.parse((await kv.getStr(`season:${prev.id}`)) ?? "null") as SeasonDto["previous"];
    if (!previous) {
      const p = await standings(prev);
      previous = p.standing;
      // Freeze only a fully parsed week, or the payout would rest on partial trades.
      if (p.complete) await kv.setStr(`season:${prev.id}`, JSON.stringify(previous));
    }
    const current = await standings(cur);
    const calls = (await getSnapshot()).calls;
    const details: SeasonDto["details"] = {};
    for (const r of current.standing.callers)
      details[r.caller] = { ...callerDetail(r.caller, calls, cur), change: rankChange(r.caller, calls, now) };
    return {
      ...current.standing,
      partial: !current.complete,
      updatedAt: now,
      previous: previous.callers.length || previous.traders.length ? previous : null,
      details,
    };
  });
}

export async function getFrozenSeason(id: string): Promise<SeasonDto["previous"]> {
  return JSON.parse((await getKv().getStr(`season:${id}`)) ?? "null");
}
