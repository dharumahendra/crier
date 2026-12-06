import { describe, expect, it } from "vitest";
import { phoenixSummary, type PhoenixMarket, type PhoenixPrices } from "@/lib/phoenix";

// Shapes as returned by perp-api.phoenix.trade on 2026-12-06.
const markets: PhoenixMarket[] = [
  {
    symbol: "SOL",
    marketStatus: "active",
    baseLotsDecimals: 2,
    leverageTiers: [{ maxLeverage: 25 }, { maxLeverage: 1 }],
    statsSnapshot: { openInterestBaseLots: "2539085" },
  },
];
const prices: PhoenixPrices = {
  slot: 478042694,
  markets: [{ symbol: "SOL", best_bid: 58.95, best_ask: 58.96, mid: 58.955, mark_price: 58.93, last_update_slot: 478042694 }],
};

describe("phoenixSummary", () => {
  it("joins market stats and prices", () => {
    expect(phoenixSummary(markets, prices, "SOL")).toEqual({
      symbol: "SOL",
      status: "active",
      openInterest: 25390.85,
      maxLeverage: 25,
      markPrice: 58.93,
      mid: 58.955,
    });
  });

  it("still works without prices", () => {
    expect(phoenixSummary(markets, null, "SOL")?.markPrice).toBeNull();
  });

  it("returns null for an unlisted symbol", () => {
    expect(phoenixSummary(markets, prices, "JUP")).toBeNull();
  });
});
