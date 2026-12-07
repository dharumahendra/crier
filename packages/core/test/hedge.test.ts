import { describe, expect, it } from "vitest";
import { hedgeFor } from "../src/hedge";
import { initialPriceBps } from "../src/fairPrice";

const base = { spot: 60, target: 61, now: 0, endTs: 4 * 3600, sigmaBps: 8000, direction: "above" as const, yes: 100, no: 0 };

describe("hedgeFor (D4)", () => {
  it("Back above → short; Fade above → long; Back below → long", () => {
    expect(hedgeFor(base)!.perpSize).toBeLessThan(0);
    expect(hedgeFor({ ...base, yes: 0, no: 100 })!.perpSize).toBeGreaterThan(0);
    expect(hedgeFor({ ...base, direction: "below" })!.perpSize).toBeGreaterThan(0);
  });

  it("matches a finite difference of the fair price", () => {
    const h = hedgeFor(base)!;
    const p = (spot: number) => (initialPriceBps({ ...base, spot }) / 10_000) * base.yes;
    const fd = (p(60.05) - p(59.95)) / 0.1;
    expect(h.deltaUsdcPerUsd).toBeCloseTo(fd, 0);
    expect(h.notionalUsd).toBeCloseTo(Math.abs(h.perpSize) * 60, 6);
  });

  it("none for a flat or expired position", () => {
    expect(hedgeFor({ ...base, yes: 5, no: 5 })).toBeNull();
    expect(hedgeFor({ ...base, now: base.endTs })).toBeNull();
  });
});
