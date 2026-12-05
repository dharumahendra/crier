import { describe, expect, it } from "vitest";
import { callPhase, decodeCall, decodeCallerProfile, decodeConfig } from "../src/accounts";
import { FEEDS } from "../src/constants";
import { callPda, callerProfilePda } from "../src/pda";
import { PublicKey } from "@solana/web3.js";
import { devnetFixture, SMOKE } from "./helpers";

describe("decodeCall (devnet smoke snapshot)", () => {
  const f = devnetFixture("call");
  const c = decodeCall(f.data);

  it("decodes identity fields", () => {
    expect(c.caller.toBase58()).toBe(SMOKE.caller);
    expect(c.pmMarket.toBase58()).toBe(SMOKE.market);
    expect(c.marketId).toBe(SMOKE.marketId);
    expect(c.feedId).toBe(FEEDS.SOL.feedId);
    expect(c.asset).toBe("SOL");
    expect(callPda(c.pmMarket).toBase58()).toBe(f.pubkey);
  });

  it("decodes terms and resolution", () => {
    expect(c.direction).toBe("above");
    expect(c.targetPrice).toBe(SMOKE.targetCents);
    expect(c.targetExpo).toBe(-2);
    expect(c.target).toBeCloseTo(53.97, 8);
    expect(c.endTs).toBe(SMOKE.endTs);
    expect(c.status).toBe("resolved");
    expect(c.outcome).toBe("yes");
    expect(c.adminResolved).toBe(false);
    expect(c.resolvedPrice!).toBeGreaterThan(c.target);
    expect(c.createdPrice).toBeGreaterThan(0);
    expect(c.initialPriceBps).toBe(4134);
  });

  it("rejects data with a different discriminator", () => {
    expect(() => decodeCall(devnetFixture("profile").data)).toThrow();
  });
});

describe("decodeCallerProfile", () => {
  it("decodes the smoke caller record", () => {
    const f = devnetFixture("profile");
    const p = decodeCallerProfile(f.data);
    expect(p.caller.toBase58()).toBe(SMOKE.caller);
    expect(callerProfilePda(new PublicKey(SMOKE.caller)).toBase58()).toBe(f.pubkey);
    expect(p).toMatchObject({ callsTotal: 1, callsWon: 1, callsLost: 0, openCalls: 0, callsAdminResolved: 0 });
    expect(p.feesWithdrawn).toBe(24_000n);
    expect(p.winRate).toBe(1);
  });
});

describe("decodeConfig", () => {
  it("decodes the devnet config", () => {
    const c = decodeConfig(devnetFixture("config").data);
    expect(c.feeSplitBps).toBe(2000);
    expect(c.maxCreateAge).toBe(180);
    expect(c.feeds.map((f) => f.symbol)).toEqual(["SOL", "BTC"]);
    expect(c.feeds[0].priceAccount.equals(FEEDS.SOL.priceAccount)).toBe(true);
    expect(c.feeds[1].maxPublishDelay).toBe(150);
  });
});

describe("callPhase", () => {
  const base = decodeCall(devnetFixture("call").data);
  const open = { ...base, status: "open" as const, outcome: "pending" as const };
  const VOID_AFTER = 86_400;

  it("open before end", () => {
    expect(callPhase(open, base.endTs - 1, VOID_AFTER)).toBe("live");
  });
  it("awaiting resolution after end", () => {
    expect(callPhase(open, base.endTs, VOID_AFTER)).toBe("resolvable");
  });
  it("stale-able after void window", () => {
    expect(callPhase(open, base.endTs + VOID_AFTER, VOID_AFTER)).toBe("voidable");
  });
  it("resolved and stale map through", () => {
    expect(callPhase(base, base.endTs + 10, VOID_AFTER)).toBe("resolved");
    expect(callPhase({ ...open, status: "stale" }, base.endTs + VOID_AFTER + 1, VOID_AFTER)).toBe("stale");
  });
});
