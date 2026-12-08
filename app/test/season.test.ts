import { describe, expect, it } from "vitest";
import type { CallView } from "@crier/core";
import { callerDetail, rankCallers, rankChange, rankTraders, seasonNumber, seasonOf } from "../src/lib/season";

// 2026-12-07 is a Monday.
const MON = Date.UTC(2026, 11, 7) / 1000;

describe("seasonOf", () => {
  it("is the UTC week Monday 00:00 to next Monday", () => {
    expect(seasonOf(MON + 3 * 86_400 + 5)).toEqual({ id: "2026-12-07", start: MON, end: MON + 7 * 86_400 });
    expect(seasonOf(MON).start).toBe(MON);
    expect(seasonOf(MON - 1).id).toBe("2026-11-30");
  });
});

const call = (over: Partial<CallView>): CallView =>
  ({
    address: Math.random().toString(36).slice(2),
    market: Math.random().toString(36).slice(2),
    caller: "A",
    phase: "resolved",
    outcome: "yes",
    adminResolved: false,
    initialPriceBps: 5000,
    endTs: MON + 3600,
    headline: "x",
    ...over,
  }) as CallView;

describe("rankCallers", () => {
  it("ranks by edge within the season, needs 3 settled calls", () => {
    const calls = [
      ...[0, 1, 2].map(() => call({ caller: "A", initialPriceBps: 3000 })), // edge +70
      ...[0, 1, 2].map((i) => call({ caller: "B", outcome: i ? "yes" : "no" })), // edge +17
      call({ caller: "C" }),
      call({ caller: "C" }), // only 2
      call({ caller: "B", endTs: MON - 10, outcome: "no" }), // last season: ignored
    ];
    const r = rankCallers(calls, seasonOf(MON + 10));
    expect(r.map((x) => x.caller)).toEqual(["A", "B"]);
    expect(Math.round(r[0].edgePts)).toBe(70);
    expect(r[1]).toMatchObject({ settled: 3, won: 2 });
  });
});

describe("seasonNumber", () => {
  it("counts weeks from the first season (week of 2026-11-30 = 1)", () => {
    expect(seasonNumber(seasonOf(MON - 1))).toBe(1);
    expect(seasonNumber(seasonOf(MON + 10))).toBe(2);
    expect(seasonNumber(seasonOf(MON + 7 * 86_400))).toBe(3);
  });
});

describe("callerDetail", () => {
  it("gives the last 8 results newest first and the best (least expected) win of the season", () => {
    const calls = [
      call({ caller: "A", initialPriceBps: 3000, endTs: MON + 10, headline: "SOL above $240" }),
      call({ caller: "A", initialPriceBps: 6000, endTs: MON + 20 }),
      call({ caller: "A", outcome: "no", endTs: MON + 30 }),
      call({ caller: "A", phase: "stale", outcome: "pending", endTs: MON + 40 }),
      call({ caller: "A", phase: "live", outcome: "pending", endTs: MON + 99_999 }),
      call({ caller: "B" }),
    ];
    const d = callerDetail("A", calls, seasonOf(MON + 10));
    expect(d.last.map((r) => r.result)).toEqual(["stale", "lost", "won", "won"]);
    expect(d.best).toMatchObject({ headline: "SOL above $240", multiple: 3.3 });
    expect(d.settledThisSeason).toBe(3);
  });
});

describe("rankChange", () => {
  it("compares today's caller rank with the rank a day ago (unranked → null)", () => {
    const day = 86_400;
    const calls = [
      ...[0, 1, 2].map(() => call({ caller: "A", initialPriceBps: 5000, endTs: MON + 10 })),
      ...[0, 1, 2].map(() => call({ caller: "B", initialPriceBps: 6000, endTs: MON + 10 })),
      ...[0, 1, 2].map(() => call({ caller: "C", initialPriceBps: 1000, endTs: MON + 2 * day })),
    ];
    const now = MON + 2 * day + 100;
    expect(rankChange("A", calls, now)).toBe(-1); // 1st → 2nd
    expect(rankChange("C", calls, now)).toBeNull(); // not ranked a day ago
  });
});

describe("rankTraders", () => {
  it("sums realized P&L on calls settled this season, min 3 swaps, builders excluded", () => {
    const a = call({ market: "M1" });
    const b = call({ market: "M2" });
    const old = call({ market: "M0", endTs: MON - 100 });
    const f = (wallet: string, market: string, usdcIn: number, usdcOut: number, kind: "swap" | "claim" = "swap") => ({
      wallet,
      market,
      kind,
      usdcIn,
      usdcOut,
      signature: Math.random().toString(),
      ts: MON,
    });
    const flows = [
      f("T1", "M1", 10, 0),
      f("T1", "M1", 5, 0),
      f("T1", "M2", 4, 0),
      f("T1", "M1", 0, 30, "claim"),
      f("T2", "M1", 10, 0),
      f("T2", "M2", 10, 0),
      f("T2", "M2", 10, 0),
      f("T3", "M1", 1, 0), // one swap only
      f("HOUSE", "M1", 1, 0),
      f("HOUSE", "M1", 1, 0),
      f("HOUSE", "M1", 1, 0),
      f("T1", "M0", 100, 0), // last season
    ];
    const r = rankTraders(flows, [a, b, old], seasonOf(MON + 10), new Set(["HOUSE"]));
    expect(r).toEqual([
      { wallet: "T1", pnl: 11, trades: 3, calls: 2 },
      { wallet: "T2", pnl: -30, trades: 3, calls: 2 },
    ]);
  });
});
