import { describe, expect, it } from "vitest";
import { callerScore, formatEdge, MIN_SETTLED_FOR_SCORE } from "../src/score";
import type { CallView } from "../src/views";

let n = 0;
function call(p: Partial<CallView>): CallView {
  n++;
  return {
    address: `call${n}`,
    caller: "A",
    market: `m${n}`,
    marketId: String(n),
    asset: "SOL",
    direction: "below",
    target: 50,
    headline: "SOL below $50.00",
    createdPrice: 52,
    createdTs: 1000 + n,
    endTs: 2000 + n,
    initialPriceBps: 5000,
    phase: "resolved",
    outcome: "yes",
    resolvedPrice: 49,
    adminResolved: false,
    yesPrice: null,
    thesisHash: "",
    exactOnly: false,
    resolvedPublishTime: null,
    ...p,
  };
}

describe("formatEdge", () => {
  it("signs whole points and never shows -0", () => {
    expect(formatEdge(18.4)).toBe("+18");
    expect(formatEdge(-9.6)).toBe("−10");
    expect(formatEdge(-0.3)).toBe("0");
    expect(formatEdge(0.4)).toBe("0");
    expect(formatEdge(null)).toBe("–");
  });
});

describe("callerScore", () => {
  it("is empty for a caller without settled calls", () => {
    const s = callerScore("A", [call({ phase: "live", outcome: "pending" })]);
    expect(s).toEqual({ settled: 0, won: 0, lost: 0, hitRate: null, edgePts: null, contrarian: 0, recent: [] });
  });

  it("measures edge against the opening fair price, in points", () => {
    // Won at 30% (+70), won at 60% (+40), lost at 50% (-50): mean +20 pts.
    const calls = [
      call({ initialPriceBps: 3000, outcome: "yes" }),
      call({ initialPriceBps: 6000, outcome: "yes" }),
      call({ initialPriceBps: 5000, outcome: "no" }),
    ];
    const s = callerScore("A", calls);
    expect(s.settled).toBe(3);
    expect(s.won).toBe(2);
    expect(s.lost).toBe(1);
    expect(s.hitRate).toBeCloseTo(2 / 3);
    expect(s.edgePts).toBeCloseTo(20);
    expect(s.contrarian).toBe(1); // only the win the market priced under 50%
  });

  it(`hides rates until ${MIN_SETTLED_FOR_SCORE} settled calls`, () => {
    const s = callerScore("A", [call({}), call({ outcome: "no" })]);
    expect(s.settled).toBe(2);
    expect(s.hitRate).toBeNull();
    expect(s.edgePts).toBeNull();
  });

  it("ignores other callers and admin-settled calls, but lists stale ones in recent", () => {
    const calls = [
      call({ caller: "B" }),
      call({ adminResolved: true }),
      call({ phase: "stale", outcome: "pending", endTs: 9999 }),
      call({ outcome: "yes", endTs: 5000 }),
    ];
    const s = callerScore("A", calls);
    expect(s.settled).toBe(1);
    expect(s.recent.map((r) => r.result)).toEqual(["stale", "won"]); // newest first
  });

  it("keeps the 10 most recent results", () => {
    const calls = Array.from({ length: 14 }, (_, i) => call({ endTs: 3000 + i, outcome: i % 2 ? "yes" : "no" }));
    const s = callerScore("A", calls);
    expect(s.recent).toHaveLength(10);
    expect(s.recent[0].endTs).toBe(3013);
  });
});
