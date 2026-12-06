import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PublicKey, VersionedTransaction, type VersionedTransactionResponse } from "@solana/web3.js";
import { parseTrades, totals } from "../src/activity";

// Real devnet transactions from the E2E run (raw getTransaction, base64):
// create_call + deposit, a 5 mUSDC Back, then selling all YES.
const fx = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_swaps.json"), "utf8"));

/** Same shape Connection.getTransaction returns. */
function revive(raw: any): VersionedTransactionResponse {
  const vtx = VersionedTransaction.deserialize(Buffer.from(raw.transaction[0], "base64"));
  const la = raw.meta.loadedAddresses ?? { writable: [], readonly: [] };
  return {
    slot: raw.slot,
    blockTime: raw.blockTime,
    transaction: { message: vtx.message, signatures: [] },
    meta: {
      ...raw.meta,
      loadedAddresses: { writable: la.writable.map((a: string) => new PublicKey(a)), readonly: la.readonly.map((a: string) => new PublicKey(a)) },
    },
  } as unknown as VersionedTransactionResponse;
}

const all = fx.txs.flatMap((t: { signature: string; raw: unknown }) => parseTrades(t.signature, revive(t.raw)));

describe("parseTrades (TC-I01)", () => {
  it("finds exactly the two swaps, not the create", () => {
    expect(all).toHaveLength(2);
    expect(new Set(all.map((t: { direction: string }) => t.direction))).toEqual(new Set(["usdcToYes", "yesToUsdc"]));
  });

  it("attributes trades to the market and trader", () => {
    for (const t of all) {
      expect(t.market).toBe(fx.market);
      expect(t.trader).toBe("72nb6NktaQ5KhZZv4TVa3m8Y689gJd4M4uJDSkVPyP3w");
    }
  });

  it("measures mUSDC from token balances", () => {
    const buy = all.find((t: { direction: string }) => t.direction === "usdcToYes");
    expect(buy.usdc).toBeCloseTo(5, 6);
    const sell = all.find((t: { direction: string }) => t.direction === "yesToUsdc");
    expect(sell.usdc).toBeGreaterThan(0);
  });

  it("totals", () => {
    const s = totals(all);
    expect(s.trades).toBe(2);
    expect(s.traders).toHaveLength(1);
    expect(s.volumeUsdc).toBeGreaterThan(5);
  });

  it("ignores failed and missing transactions", () => {
    expect(parseTrades("x", null)).toEqual([]);
    const failed = { ...revive(fx.txs[0].raw), meta: { ...revive(fx.txs[0].raw).meta!, err: { InstructionError: [0, "Custom"] } } };
    expect(parseTrades("x", failed as never)).toEqual([]);
  });
});
