import { describe, expect, it } from "vitest";
import { ladderTargets, orderRungs, rungsInBand, validateLadder } from "../src/lib/ladder";

describe("ladderTargets (D3)", () => {
  it("climbs for above, descends for below", () => {
    expect(ladderTargets(60, "above", 3, 5)).toEqual([60, 63, 66]);
    expect(ladderTargets(50, "below", 3, 10)).toEqual([50, 45, 40]);
  });
  it("rounds BTC-size targets to $50 and clamps the rung count", () => {
    expect(ladderTargets(98_000, "above", 9, 1)).toEqual([98_000, 99_000, 99_950, 100_950]);
    expect(ladderTargets(60, "above", 1, 5)).toHaveLength(2);
  });
  it("drops duplicate rungs from a tiny step", () => {
    expect(ladderTargets(1, "above", 4, 0.1)).toEqual([1]);
  });
});

describe("validateLadder", () => {
  const c = (address: string, target: number, over: Partial<{ caller: string; asset: string; direction: string; endTs: number }> = {}) => ({
    address,
    target,
    caller: "W",
    asset: "SOL",
    direction: "above",
    endTs: 100,
    ...over,
  });
  it("accepts 2–4 sibling calls by the signer", () => {
    expect(validateLadder([c("a", 60), c("b", 63), c("d", 66)], "W")).toEqual({ ok: true });
  });
  it("refuses mixes, strangers, duplicates and missing calls", () => {
    expect(validateLadder([c("a", 60)], "W")).toMatchObject({ ok: false });
    expect(validateLadder([c("a", 60), c("b", 63, { caller: "X" })], "W")).toMatchObject({ ok: false, error: "Only the caller can link their calls." });
    expect(validateLadder([c("a", 60), c("b", 63, { endTs: 200 })], "W")).toMatchObject({ ok: false });
    expect(validateLadder([c("a", 60), c("b", 60)], "W")).toMatchObject({ ok: false });
    expect(validateLadder([c("a", 60), c("a", 63)], "W")).toMatchObject({ ok: false });
    expect(validateLadder([c("a", 60), null], "W")).toMatchObject({ ok: false });
  });
  it("orders rungs easiest first", () => {
    expect(orderRungs([c("x", 66), c("y", 60)]).map((r) => r.target)).toEqual([60, 66]);
    expect(orderRungs([c("x", 40, { direction: "below" }), c("y", 50, { direction: "below" })]).map((r) => r.target)).toEqual([50, 40]);
  });
});

describe("rungsInBand", () => {
  it("checks every rung against ±50% of spot", () => {
    expect(rungsInBand([60, 63, 66], 60.5)).toBe(true);
    expect(rungsInBand([60, 90, 120], 60.5)).toBe(false);
    expect(rungsInBand([60], 60)).toBe(false);
  });
});
