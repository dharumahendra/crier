import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { accrue, decodeMarket, normInv, quoteBuy, reservesFromPrice, yesPrice } from "../src/quote";
import { normCdf } from "../src/fairPrice";
import { devnetFixture } from "./helpers";

// Open devnet market snapshot; the same block's simulateTransaction of a real
// 5 mUSDC buy (dev wallet, 2026-12-05) returned these token amounts.
const open = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_open_market.json"), "utf8"));
const OPEN = decodeMarket(Buffer.from(open.data, "base64"));
const SIM_AT = open.slotTime + 2;
const SIM_5_YES = 22_889_035;
const SIM_5_NO = 6_225_088;
const bpsDiff = (a: number, b: number) => (Math.abs(a - b) / b) * 10_000;

describe("normInv", () => {
  it("inverts normCdf across the range, including tails", () => {
    for (const p of [1e-4, 0.01, 0.2, 0.5, 0.8, 0.99, 1 - 1e-4]) {
      expect(normCdf(normInv(p))).toBeCloseTo(p, 6);
    }
  });
});

describe("reservesFromPrice", () => {
  it("round-trips the price identity P = Phi((y - x) / L)", () => {
    const { x, y } = reservesFromPrice(0.3, 1_000_000);
    expect(normCdf((y - x) / 1_000_000)).toBeCloseTo(0.3, 6);
  });
});

describe("accrue", () => {
  it("keeps the price and shrinks reserves as L_eff decays", () => {
    const a = accrue(OPEN, SIM_AT);
    const later = accrue(OPEN, SIM_AT + 86_400);
    expect(later.price).toBeCloseTo(a.price, 9);
    expect(later.reserveYes + later.reserveNo).toBeLessThan(a.reserveYes + a.reserveNo);
  });

  it("is a no-op for resolved markets", () => {
    const resolved = decodeMarket(devnetFixture("market").data);
    expect(accrue(resolved, resolved.endTs + 10).reserveYes).toBe(resolved.reserveYes);
  });
});

describe("quoteBuy matches on-chain swaps", () => {
  it("YES buy within 2 bps of a simulated devnet swap", () => {
    const q = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 5, side: "yes" });
    expect(bpsDiff(q.expectedOutRaw, SIM_5_YES)).toBeLessThan(2);
    expect(q.minOutRaw).toBeLessThanOrEqual(SIM_5_YES);
  });

  it("NO buy within 2 bps of a simulated devnet swap", () => {
    const q = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 5, side: "no" });
    expect(bpsDiff(q.expectedOutRaw, SIM_5_NO)).toBeLessThan(2);
  });

  it("applies the 2% fee and slippage", () => {
    const q = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 1, side: "yes", slippageBps: 300 });
    expect(q.amountInRaw).toBe(1_000_000);
    expect(q.minOutRaw).toBe(Math.floor((q.expectedOutRaw * 9700) / 10_000));
    // Small buy: tokens ~= 0.98 / price.
    expect(q.expectedOutRaw / 1e6).toBeCloseTo(0.98 / q.priceBefore, 1);
    expect(q.avgPrice).toBeGreaterThan(q.priceBefore);
  });

  it("bigger buys pay more per token", () => {
    const small = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 1, side: "yes" });
    const big = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 200, side: "yes" });
    expect(big.avgPrice).toBeGreaterThan(small.avgPrice);
    expect(big.priceAfter).toBeGreaterThan(small.priceAfter);
  });

  it("YES and NO prices sum to 1", () => {
    const y = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 1, side: "yes" }).priceBefore;
    const n = quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 1, side: "no" }).priceBefore;
    expect(y + n).toBeCloseTo(1, 9);
    expect(yesPrice(OPEN, SIM_AT)).toBeCloseTo(y, 12);
  });

  it("refuses closed markets and bad input", () => {
    const resolved = decodeMarket(devnetFixture("market").data);
    expect(() => quoteBuy({ market: resolved, now: resolved.endTs - 10, amountUsdc: 1, side: "yes" })).toThrow("market closed");
    expect(() => quoteBuy({ market: OPEN, now: OPEN.endTs, amountUsdc: 1, side: "yes" })).toThrow("market closed");
    expect(() => quoteBuy({ market: OPEN, now: SIM_AT, amountUsdc: 0, side: "yes" })).toThrow();
  });
});
