import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sortFeed, toCallView } from "../src/views";
import { decodeCall } from "../src/accounts";
import { decodeMarket } from "../src/quote";
import { devnetFixture, SMOKE } from "./helpers";

const callF = devnetFixture("call");
const marketF = devnetFixture("market");
const open = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_open_market.json"), "utf8"));

describe("toCallView", () => {
  it("summarises a resolved call", () => {
    const v = toCallView(callF.pubkey, decodeCall(callF.data), decodeMarket(marketF.data), SMOKE.endTs + 100, 86_400);
    expect(v).toMatchObject({
      address: SMOKE.call,
      caller: SMOKE.caller,
      market: SMOKE.market,
      marketId: SMOKE.marketId.toString(),
      asset: "SOL",
      direction: "above",
      target: 53.97,
      phase: "resolved",
      outcome: "yes",
      yesPrice: null,
    });
    expect(v.headline).toBe("SOL above $53.97");
    expect(JSON.parse(JSON.stringify(v))).toEqual(v); // serialisable for API routes
  });

  it("prices a live call from its market", () => {
    const call = { ...decodeCall(callF.data), status: "open" as const, outcome: "pending" as const, endTs: open.slotTime + 3600 };
    const market = decodeMarket(Buffer.from(open.data, "base64"));
    const v = toCallView(callF.pubkey, call, { ...market, endTs: call.endTs }, open.slotTime, 86_400);
    expect(v.phase).toBe("live");
    expect(v.yesPrice).toBeGreaterThan(0);
    expect(v.yesPrice).toBeLessThan(1);
  });

  it("formats below calls and big targets", () => {
    const call = { ...decodeCall(callF.data), direction: "below" as const, target: 104250 };
    const v = toCallView(callF.pubkey, { ...call, asset: "BTC" }, null, SMOKE.endTs + 100, 86_400);
    expect(v.headline).toBe("BTC below $104,250");
  });
});

describe("sortFeed", () => {
  const mk = (address: string, phase: string, endTs: number) => ({ address, phase, endTs }) as never;
  it("live soonest-first, then resolvable, then finished newest-first", () => {
    const sorted = sortFeed([
      mk("done-old", "resolved", 100),
      mk("live-late", "live", 900),
      mk("resolvable", "resolvable", 500),
      mk("live-soon", "live", 600),
      mk("done-new", "resolved", 300),
    ]);
    expect(sorted.map((x: { address: string }) => x.address)).toEqual(["live-soon", "live-late", "resolvable", "done-new", "done-old"]);
  });
});
