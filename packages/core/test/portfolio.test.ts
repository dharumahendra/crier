import { describe, expect, it } from "vitest";
import { portfolioTotals, positionsFor, type Balance } from "../src/portfolio";
import type { CallView } from "../src/views";

let n = 0;
function call(p: Partial<CallView>): CallView {
  n++;
  return {
    address: `call${n}`,
    caller: "C",
    market: `m${n}`,
    marketId: String(n),
    asset: "SOL",
    direction: "below",
    target: 50,
    headline: "SOL below $50.00",
    createdPrice: 52,
    createdTs: 1000,
    endTs: 2000 + n,
    initialPriceBps: 5000,
    phase: "live",
    outcome: "pending",
    resolvedPrice: null,
    adminResolved: false,
    yesPrice: 0.25,
    thesisHash: "",
    exactOnly: false,
    resolvedPublishTime: null,
    ...p,
  };
}
const M = 1_000_000n;
const bal = (entries: [string, number, number][]) =>
  new Map<string, Balance>(entries.map(([m, y, no]) => [m, { yesRaw: BigInt(y) * M, noRaw: BigInt(no) * M }]));

describe("positionsFor", () => {
  it("values a live position at the current odds", () => {
    const c = call({ yesPrice: 0.25 });
    const [p] = positionsFor([c], bal([[c.market, 40, 0]]));
    expect(p).toMatchObject({ call: c.address, status: "live", yes: 40, no: 0, valueUsdc: 10, claimableUsdc: 0 });
  });

  it("makes the winning side of a settled call claimable", () => {
    const yes = call({ phase: "resolved", outcome: "yes", yesPrice: null });
    const no = call({ phase: "resolved", outcome: "no", yesPrice: null });
    const ps = positionsFor([yes, no], bal([[yes.market, 40, 5], [no.market, 40, 0]]));
    expect(ps.find((p) => p.call === yes.address)).toMatchObject({ status: "won", valueUsdc: 40, claimableUsdc: 40 });
    expect(ps.find((p) => p.call === no.address)).toMatchObject({ status: "lost", valueUsdc: 0, claimableUsdc: 0 });
  });

  it("keeps settling and stale calls without a value", () => {
    const settling = call({ phase: "resolvable", yesPrice: null });
    const stale = call({ phase: "stale", yesPrice: null });
    const ps = positionsFor([settling, stale], bal([[settling.market, 1, 0], [stale.market, 0, 2]]));
    expect(ps.map((p) => [p.status, p.valueUsdc])).toEqual([
      ["settling", null],
      ["stale", null],
    ]);
  });

  it("skips calls with nothing held, ignoring dust under 0.000001", () => {
    const a = call({});
    const b = call({});
    const balances = new Map<string, Balance>([
      [a.market, { yesRaw: 0n, noRaw: 0n }],
      [b.market, { yesRaw: 1n, noRaw: 0n }],
    ]);
    expect(positionsFor([a, b], balances).map((p) => p.call)).toEqual([b.address]);
  });

  it("orders claimable first, then live by end time, then the rest newest first", () => {
    const live2 = call({ endTs: 9000 });
    const live1 = call({ endTs: 8000 });
    const lost = call({ phase: "resolved", outcome: "no", yesPrice: null, endTs: 100 });
    const won = call({ phase: "resolved", outcome: "yes", yesPrice: null, endTs: 50 });
    const ps = positionsFor([live2, lost, live1, won], bal([[live2.market, 1, 0], [live1.market, 1, 0], [lost.market, 1, 0], [won.market, 1, 0]]));
    expect(ps.map((p) => p.call)).toEqual([won.address, live1.address, live2.address, lost.address]);
  });
});

describe("portfolioTotals", () => {
  it("sums value and claimable, counting open and claimable positions", () => {
    const live = call({ yesPrice: 0.5 });
    const won = call({ phase: "resolved", outcome: "yes", yesPrice: null });
    const t = portfolioTotals(positionsFor([live, won], bal([[live.market, 10, 10], [won.market, 3, 0]])));
    expect(t).toEqual({ valueUsdc: 13, claimableUsdc: 3, open: 1, claimable: 1 });
  });
});
