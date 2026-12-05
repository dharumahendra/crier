import { describe, expect, it } from "vitest";
import { validateCallInput, type CallInput } from "../src/validate";

const NOW = 1_765_000_000;
const ok: CallInput = {
  asset: "SOL",
  direction: "above",
  target: 70,
  endTs: NOW + 3600,
  liquidityUsdc: 50,
  spot: 66,
  pricePublishTime: NOW - 10,
  now: NOW,
};
const codes = (i: Partial<CallInput>) => {
  const r = validateCallInput({ ...ok, ...i });
  return r.ok ? [] : r.errors.map((e) => e.code);
};

describe("validateCallInput", () => {
  it("accepts a valid call", () => {
    expect(validateCallInput(ok)).toEqual({ ok: true });
  });

  it("rejects unknown assets", () => {
    expect(codes({ asset: "ETH" as never })).toContain("asset_not_allowed");
  });

  it("enforces the 15 min minimum with a 60 s safety buffer", () => {
    expect(codes({ endTs: NOW + 900 })).toContain("end_too_soon");
    expect(codes({ endTs: NOW + 959 })).toContain("end_too_soon");
    expect(codes({ endTs: NOW + 960 })).toEqual([]);
  });

  it("enforces the 30 day maximum", () => {
    expect(codes({ endTs: NOW + 30 * 86_400 })).toEqual([]);
    expect(codes({ endTs: NOW + 30 * 86_400 + 1 })).toContain("end_too_far");
  });

  it("requires a target within ±50% of spot", () => {
    expect(codes({ target: 0 })).toContain("invalid_target");
    expect(codes({ target: 99 })).toEqual([]);
    expect(codes({ target: 99.01 })).toContain("target_out_of_band");
    expect(codes({ target: 33 })).toEqual([]);
    expect(codes({ target: 32.99 })).toContain("target_out_of_band");
  });

  it("requires at least 50 mUSDC of liquidity", () => {
    expect(codes({ liquidityUsdc: 49.99 })).toContain("liquidity_too_low");
  });

  it("asks for a fresher price before the on-chain 180 s limit", () => {
    expect(codes({ pricePublishTime: NOW - 150 })).toEqual([]);
    expect(codes({ pricePublishTime: NOW - 151 })).toContain("stale_price");
  });

  it("limits the market name to 32 bytes", () => {
    expect(codes({ name: "x".repeat(32) })).toEqual([]);
    expect(codes({ name: "x".repeat(33) })).toContain("name_too_long");
    expect(codes({ name: "" })).toContain("name_empty");
  });

  it("reports several errors at once", () => {
    expect(codes({ target: 200, liquidityUsdc: 1 })).toEqual(["target_out_of_band", "liquidity_too_low"]);
  });
});
