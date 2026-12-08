import { describe, expect, it } from "vitest";
import { pickFirstUpdateAfter, updateUrls } from "../src/exactPrice";

const parsed = (prev: number, publish: number) => ({ binary: { data: ["AAAA"] }, parsed: [{ price: { publish_time: publish }, metadata: { prev_publish_time: prev } }] });

describe("B4 exact price", () => {
  it("builds Benchmarks then Hermes URLs for end_ts", () => {
    const [b, h] = updateUrls("ef0d", 1000);
    expect(b).toBe("https://benchmarks.pyth.network/v1/updates/price/1000?ids=ef0d&encoding=base64&parsed=true");
    expect(h).toBe("https://hermes.pyth.network/v2/updates/price/1000?ids[]=ef0d&encoding=base64&parsed=true");
  });

  it("accepts only the update straddling end_ts", () => {
    expect(pickFirstUpdateAfter(parsed(999, 1000), 1000)).toEqual({ data: "AAAA", publishTime: 1000 });
    expect(pickFirstUpdateAfter(parsed(1000, 1001), 1000)).toBeNull();
    expect(pickFirstUpdateAfter(parsed(998, 999), 1000)).toBeNull();
    expect(pickFirstUpdateAfter({}, 1000)).toBeNull();
  });
});
