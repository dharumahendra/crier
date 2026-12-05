import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodePriceUpdateV2, priceToNumber } from "../src/decode";
import { FEEDS } from "../src/constants";

function fixture(name: string): Buffer {
  const j = JSON.parse(readFileSync(join(__dirname, "../../../tests/fixtures", name), "utf8"));
  return Buffer.from(j.account.data[0], "base64");
}

describe("decodePriceUpdateV2", () => {
  it("decodes the SOL sponsor feed account (Full verification)", () => {
    const p = decodePriceUpdateV2(fixture("sol_feed.json"));
    expect(p.verification).toBe("full");
    expect(p.feedId).toBe(FEEDS.SOL.feedId);
    expect(p.price).toBe(5_540_231_476n);
    expect(p.conf).toBe(2_527_749n);
    expect(p.expo).toBe(-8);
    expect(p.publishTime).toBe(1_796_481_995);
    expect(priceToNumber(p.price, p.expo)).toBeCloseTo(55.40231476, 8);
  });

  it("decodes the BTC sponsor feed account", () => {
    const p = decodePriceUpdateV2(fixture("btc_feed.json"));
    expect(p.feedId).toBe(FEEDS.BTC.feedId);
    expect(p.expo).toBe(-8);
    expect(p.price > 0n).toBe(true);
  });

  it("handles Partial verification (2-byte enum)", () => {
    const full = fixture("sol_feed.json");
    // Rebuild as Partial{num_signatures: 3}: insert one byte after the tag.
    const partial = Buffer.concat([full.subarray(0, 40), Buffer.from([0, 3]), full.subarray(41)]);
    const p = decodePriceUpdateV2(partial);
    expect(p.verification).toBe("partial");
    expect(p.feedId).toBe(FEEDS.SOL.feedId);
    expect(p.price).toBe(5_540_231_476n);
  });

  it("rejects short data", () => {
    expect(() => decodePriceUpdateV2(Buffer.alloc(40))).toThrow();
  });
});
