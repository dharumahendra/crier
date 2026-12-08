import { describe, expect, it } from "vitest";
import type { LedgerRow } from "../src/lib/ledger";
import { buildLanding, CALLER_FEE_SHARE, FEE_DAYS } from "../src/lib/landing";

const DAY = 86_400;
const NOW = 100 * DAY + 3600;
const row = (p: Partial<LedgerRow>): LedgerRow => ({
  signature: `sig${Math.random()}`,
  blockTime: NOW - 60,
  call: "CALL1",
  headline: "SOL above $240",
  trader: "T1",
  label: "Back",
  usdc: 100,
  origin: "independent",
  wallet: "burner",
  ...p,
});
const calls = [
  { address: "CALL1", caller: "C1" },
  { address: "CALL2", caller: "C1" },
];

describe("buildLanding", () => {
  it("sums volume and trades per call", () => {
    const d = buildLanding([row({ usdc: 100 }), row({ usdc: 40, label: "Sell YES" }), row({ call: "CALL2", usdc: 5 })], calls, {}, NOW);
    expect(d.perCall.CALL1).toEqual({ volume: 140, trades: 2 });
    expect(d.perCall.CALL2).toEqual({ volume: 5, trades: 1 });
  });

  it("keeps the three newest trades per caller with the caller's share", () => {
    const rows = [row({ signature: "a" }), row({ signature: "b", label: "Fade" }), row({ signature: "c", label: "Copy Fade", follower: "F1" }), row({ signature: "d" })];
    const r = buildLanding(rows, calls, {}, NOW).recentByCaller.C1;
    expect(r.map((t) => t.signature)).toEqual(["a", "b", "c"]);
    expect(r.map((t) => t.side)).toEqual(["back", "fade", "fade"]);
    expect(r[2].trader).toBe("F1");
    expect(r[0].toCaller).toBeCloseTo(100 * CALLER_FEE_SHARE);
  });

  it("buckets fees by UTC day, today last", () => {
    const f = buildLanding([row({ blockTime: NOW }), row({ blockTime: NOW - DAY }), row({ blockTime: NOW - 30 * DAY })], calls, {}, NOW).feesByCaller.C1;
    expect(f).toHaveLength(FEE_DAYS);
    expect(f[FEE_DAYS - 1]).toBeCloseTo(0.8);
    expect(f[FEE_DAYS - 2]).toBeCloseTo(0.8);
    expect(f.reduce((s, v) => s + v, 0)).toBeCloseTo(1.6);
  });

  it("ignores trades on unknown calls for caller data", () => {
    const d = buildLanding([row({ call: "OTHER" })], calls, {}, NOW);
    expect(d.recentByCaller).toEqual({});
    expect(d.perCall.OTHER.trades).toBe(1);
  });
});
