import { describe, expect, it } from "vitest";
import type { Trade } from "@crier/core";
import { buildLedger, tradeLabel } from "@/lib/ledger";

const t = (o: Partial<Trade>): Trade => ({
  signature: "sig",
  slot: 1,
  blockTime: 100,
  market: "M1",
  trader: "T",
  direction: "usdcToYes",
  usdc: 5,
  ...o,
});

describe("tradeLabel", () => {
  it("names each swap direction the way the app does", () => {
    expect(tradeLabel("usdcToYes")).toBe("Back");
    expect(tradeLabel("usdcToNo")).toBe("Fade");
    expect(tradeLabel("yesToUsdc")).toBe("Sell YES");
    expect(tradeLabel("noToUsdc")).toBe("Sell NO");
    expect(tradeLabel("yesToNo")).toBe("Switch to NO");
  });
});

describe("buildLedger", () => {
  const calls = [
    { market: "M1", address: "C1", caller: "ALICE", headline: "SOL above $60" },
    { market: "M2", address: "C2", caller: "HOUSE", headline: "BTC below $40,000" },
  ];
  const trades = [
    t({ signature: "a", trader: "BOB", usdc: 5, blockTime: 300 }),
    t({ signature: "b", trader: "ALICE", usdc: 10, blockTime: 200 }), // caller on own call
    t({ signature: "c", trader: "BUILDER", market: "M2", usdc: 1, blockTime: 400 }),
    t({ signature: "d", trader: "BOB", market: "M2", direction: "yesToUsdc", usdc: 2, blockTime: 100 }),
  ];
  const ledger = buildLedger(trades, calls, {
    builders: new Set(["BUILDER"]),
    kinds: new Map([
      ["BOB", "connected"],
      ["ALICE", "burner"],
    ]),
  });

  it("lists newest first, with the call and an origin per trade", () => {
    expect(ledger.rows.map((r) => r.signature)).toEqual(["c", "a", "b", "d"]);
    expect(ledger.rows.map((r) => r.origin)).toEqual(["builder", "independent", "self", "independent"]);
    expect(ledger.rows[1]).toMatchObject({ call: "C1", headline: "SOL above $60", label: "Back", wallet: "connected" });
  });

  it("sums trades, volume and traders per origin", () => {
    expect(ledger.byOrigin.independent).toEqual({ trades: 2, volumeUsdc: 7, traders: 1 });
    expect(ledger.byOrigin.self).toEqual({ trades: 1, volumeUsdc: 10, traders: 1 });
    expect(ledger.byOrigin.builder).toEqual({ trades: 1, volumeUsdc: 1, traders: 1 });
  });

  it("labels copy-vault trades and judges them by the follower", () => {
    const l = buildLedger([t({ signature: "x", trader: "PDA1" }), t({ signature: "y", trader: "PDA2", direction: "usdcToNo" })], calls, {
      builders: new Set(["BUILDER"]),
      kinds: new Map([["BOB", "connected"]]),
      copyTraders: new Map([
        ["PDA1", "BOB"],
        ["PDA2", "BUILDER"],
      ]),
    });
    expect(l.rows.find((r) => r.signature === "x")).toMatchObject({ label: "Copy Back", trader: "PDA1", follower: "BOB", wallet: "copy", origin: "independent" });
    expect(l.rows.find((r) => r.signature === "y")).toMatchObject({ label: "Copy Fade", follower: "BUILDER", origin: "builder" });
  });

  it("drops trades on markets that are not Crier calls", () => {
    const l = buildLedger([t({ market: "OTHER" })], calls, { builders: new Set(), kinds: new Map() });
    expect(l.rows).toEqual([]);
  });
});
