import { describe, expect, it } from "vitest";
import { initialPriceBps, normCdf } from "../src/fairPrice";

const NOW = 1_765_000_000;
const DAY = 86_400;

describe("normCdf", () => {
  it("matches known values", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 7);
    expect(normCdf(1)).toBeCloseTo(0.841344746, 6);
    expect(normCdf(-1.96)).toBeCloseTo(0.024997895, 6);
  });
});

describe("initialPriceBps", () => {
  const base = { now: NOW, endTs: NOW + DAY, sigmaBps: 8000 };

  it("TC-P09: spot == target gives ~50%", () => {
    const bps = initialPriceBps({ ...base, spot: 66, target: 66, direction: "above" });
    expect(Math.abs(bps - 5000)).toBeLessThanOrEqual(100);
  });

  it("Above: higher target means lower YES price", () => {
    const a = initialPriceBps({ ...base, spot: 66, target: 68, direction: "above" });
    const b = initialPriceBps({ ...base, spot: 66, target: 72, direction: "above" });
    expect(a).toBeLessThan(5000);
    expect(b).toBeLessThan(a);
  });

  it("Below is the complement of Above", () => {
    const above = initialPriceBps({ ...base, spot: 66, target: 70, direction: "above" });
    const below = initialPriceBps({ ...base, spot: 66, target: 70, direction: "below" });
    expect(Math.abs(above + below - 10000)).toBeLessThanOrEqual(1);
  });

  it("clamps to 300..9700", () => {
    expect(initialPriceBps({ ...base, spot: 66, target: 99, direction: "above" })).toBe(300);
    expect(initialPriceBps({ ...base, spot: 66, target: 33, direction: "above" })).toBe(9700);
  });

  it("agrees with the on-chain sanity rule (pricing_check.rs)", () => {
    // YES winning now => >= 5000, YES losing now => <= 5000, for tiny moves too.
    for (const target of [65.99, 65.9999, 66.0001, 66.01, 60, 72]) {
      for (const direction of ["above", "below"] as const) {
        const bps = initialPriceBps({ ...base, endTs: NOW + 900, spot: 66, target, direction });
        const yesWinning = direction === "above" ? 66 > target : 66 < target;
        if (yesWinning) expect(bps).toBeGreaterThanOrEqual(5000);
        else expect(bps).toBeLessThanOrEqual(5000);
      }
    }
  });

  it("treats expired or past end as minimal tau without NaN", () => {
    const bps = initialPriceBps({ ...base, endTs: NOW - 10, spot: 66, target: 66.5, direction: "above" });
    expect(Number.isFinite(bps)).toBe(true);
  });
});
