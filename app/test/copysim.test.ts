import { describe, expect, it } from "vitest";
import type { CallView } from "@crier/core";
import { simulateCopy } from "../src/lib/copysim";

const call = (over: Partial<CallView>): CallView =>
  ({
    address: Math.random().toString(36).slice(2),
    caller: "C",
    phase: "resolved",
    outcome: "yes",
    adminResolved: false,
    initialPriceBps: 5000,
    createdTs: 1_000,
    endTs: 2_000,
    headline: "SOL above $1",
    ...over,
  }) as CallView;

describe("simulateCopy", () => {
  it("backs each settled call at its opening odds after the 2% swap fee", () => {
    const r = simulateCopy([call({ outcome: "yes" }), call({ outcome: "no" })], { perCall: 10, since: 0 });
    // won: 10 × 0.98 / 0.5 = 19.6 tokens → +9.6; lost: −10
    expect(r.calls).toBe(2);
    expect(r.spent).toBe(20);
    expect(r.pnl).toBeCloseTo(-0.4, 6);
    expect(r.bars.map((b) => Math.round(b.pnl * 10) / 10)).toEqual([9.6, -10]);
  });

  it("skips open, admin-settled and old calls, and orders bars oldest first", () => {
    const r = simulateCopy(
      [
        call({ phase: "live", outcome: "pending" }),
        call({ adminResolved: true }),
        call({ endTs: 50 }),
        call({ endTs: 3_000, initialPriceBps: 2500 }),
        call({ endTs: 2_500 }),
      ],
      { perCall: 10, since: 100 },
    );
    expect(r.calls).toBe(2);
    expect(r.bars[0].pnl).toBeCloseTo(9.6, 6);
    expect(r.bars[1].pnl).toBeCloseTo(29.2, 6);
  });
});
