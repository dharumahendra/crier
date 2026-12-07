import { describe, expect, it } from "vitest";
import { opposingHolding } from "@/lib/opposite";

const pos = (yesRaw: bigint, noRaw: bigint) => ({ yesRaw, noRaw });

describe("opposingHolding", () => {
  it("is null without a position", () => {
    expect(opposingHolding("yes", null)).toBeNull();
    expect(opposingHolding("no", undefined)).toBeNull();
  });

  it("is null when only the picked side is held", () => {
    expect(opposingHolding("yes", pos(5_000_000n, 0n))).toBeNull();
    expect(opposingHolding("no", pos(0n, 5_000_000n))).toBeNull();
  });

  it("returns the other side when buying against it", () => {
    expect(opposingHolding("no", pos(5_000_000n, 0n))).toEqual({ side: "yes", raw: 5_000_000n });
    expect(opposingHolding("yes", pos(0n, 2_000_000n))).toEqual({ side: "no", raw: 2_000_000n });
  });

  it("still warns when both sides are already held", () => {
    expect(opposingHolding("yes", pos(1n, 3n))).toEqual({ side: "no", raw: 3n });
  });
});
