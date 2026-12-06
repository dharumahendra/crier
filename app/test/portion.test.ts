import { describe, expect, it } from "vitest";
import { SELL_PORTIONS, sellPortion } from "@/lib/portion";

describe("sellPortion", () => {
  it("offers a quarter, half and all", () => {
    expect(SELL_PORTIONS).toEqual([25, 50, 100]);
  });

  it("splits raw token amounts, rounding down", () => {
    expect(sellPortion(10_000_000n, 25)).toBe(2_500_000n);
    expect(sellPortion(10_000_001n, 50)).toBe(5_000_000n);
    expect(sellPortion(3n, 25)).toBe(0n);
  });

  it("sells everything at 100%, never more", () => {
    expect(sellPortion(7_654_321n, 100)).toBe(7_654_321n);
  });
});
