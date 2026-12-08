import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodeMarket, quoteBuy, yesPrice } from "../src/quote";
import { COPY_QUOTE_TOLERANCE_BPS, copyExecuteMinOutput, copyMinOutput } from "../src/vaults";

const open = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_open_market.json"), "utf8"));
const OPEN = decodeMarket(Buffer.from(open.data, "base64"));
const AT = open.slotTime + 2;

describe("copyExecuteMinOutput (B3)", () => {
  const amount = 5_000_000n;
  const atOpening = Math.round(yesPrice(OPEN, AT) * 10_000);

  it("asks for the exact quote less 1% when the pool is still near the opening price", () => {
    const q = quoteBuy({ market: OPEN, now: AT, amountUsdc: 5, side: "yes", slippageBps: COPY_QUOTE_TOLERANCE_BPS });
    const min = copyExecuteMinOutput({ market: OPEN, now: AT, amountInRaw: amount, fade: false, initialPriceBps: atOpening });
    expect(min).toBe(BigInt(q.minOutRaw));
    expect(min! >= copyMinOutput(amount, atOpening, false)).toBe(true);
    expect(COPY_QUOTE_TOLERANCE_BPS).toBe(100);
  });

  it("skips (null) when the pool already moved past the program's 5% floor", () => {
    // the call opened much cheaper than YES trades now: the copy would fail on-chain
    expect(copyExecuteMinOutput({ market: OPEN, now: AT, amountInRaw: amount, fade: false, initialPriceBps: Math.max(300, atOpening - 1500) })).toBeNull();
  });

  it("never asks for less than the program floor", () => {
    const fade = copyExecuteMinOutput({ market: OPEN, now: AT, amountInRaw: amount, fade: true, initialPriceBps: atOpening });
    expect(fade! >= copyMinOutput(amount, atOpening, true)).toBe(true);
  });
});
