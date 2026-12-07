import { describe, expect, it } from "vitest";
import type { CallView } from "@crier/core";
import { rankCallers, rankTraders, seasonOf } from "../src/lib/season";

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
