import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PublicKey, VersionedTransaction, type VersionedTransactionResponse } from "@solana/web3.js";
import { costBasis, parseTxFlows, parseWalletFlows, pnlOf, pnlSummary, type Flow } from "../src/cost";

// Same real devnet fixture as activity.test: create_call + deposit, a 5 mUSDC Back, then selling all YES.
const fx = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_swaps.json"), "utf8"));
const TRADER = "72nb6NktaQ5KhZZv4TVa3m8Y689gJd4M4uJDSkVPyP3w";

function revive(raw: any): VersionedTransactionResponse {
  const vtx = VersionedTransaction.deserialize(Buffer.from(raw.transaction[0], "base64"));
  const la = raw.meta.loadedAddresses ?? { writable: [], readonly: [] };
  return {
    slot: raw.slot,
    blockTime: raw.blockTime,
    transaction: { message: vtx.message, signatures: [] },
    meta: { ...raw.meta, loadedAddresses: { writable: la.writable.map((a: string) => new PublicKey(a)), readonly: la.readonly.map((a: string) => new PublicKey(a)) } },
  } as unknown as VersionedTransactionResponse;
}

const flows: Flow[] = fx.txs.flatMap((t: { signature: string; raw: unknown }) => parseWalletFlows(t.signature, revive(t.raw), TRADER));

describe("parseWalletFlows (F3)", () => {
  it("counts the buy and the sell, not the create + deposit", () => {
    expect(flows).toHaveLength(2);
    expect(flows.every((f) => f.market === fx.market && f.kind === "swap")).toBe(true);
    const [buy, sell] = [...flows].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
    expect(buy.usdcIn).toBeCloseTo(5, 6);
    expect(buy.usdcOut).toBe(0);
    expect(sell.usdcIn).toBe(0);
    expect(sell.usdcOut).toBeGreaterThan(0);
  });

  it("ignores another wallet's view of the same txs, and failed txs", () => {
    expect(fx.txs.flatMap((t: { signature: string; raw: unknown }) => parseWalletFlows(t.signature, revive(t.raw), "11111111111111111111111111111111"))).toEqual([]);
    const failed = { ...revive(fx.txs[1].raw), meta: { ...revive(fx.txs[1].raw).meta!, err: { InstructionError: [0, "Custom"] } } };
    expect(parseWalletFlows("x", failed as never, TRADER)).toEqual([]);
    expect(parseWalletFlows("x", null, TRADER)).toEqual([]);
  });
});

describe("parseTxFlows", () => {
  it("finds the trader without being told who it is", () => {
    const all = fx.txs.flatMap((t: { signature: string; raw: unknown }) => parseTxFlows(t.signature, revive(t.raw)));
    expect(all).toHaveLength(2);
    expect(all.every((f: { wallet: string }) => f.wallet === TRADER)).toBe(true);
  });
});

describe("costBasis + pnlOf", () => {
  it("sums per market and computes P&L with what is still held", () => {
    const f = (market: string, usdcIn: number, usdcOut: number, ts: number, kind: Flow["kind"] = "swap"): Flow => ({ signature: `${ts}`, ts, market, kind, usdcIn, usdcOut });
    const b = costBasis([f("A", 10, 0, 1), f("A", 0, 4, 3), f("A", 0, 12, 5, "claim"), f("B", 5, 0, 2)]);
    expect(b.get("A")).toEqual({ paid: 10, received: 16, trades: 2, firstTs: 1, lastTs: 5 });
    expect(pnlOf(b.get("A")!, 0)).toBe(6);
    expect(pnlOf(b.get("B")!, 3.5)).toBe(-1.5);
  });

  it("pnlSummary splits held and closed markets", () => {
    const basis = new Map([
      ["A", { paid: 10, received: 0 }],
      ["B", { paid: 5, received: 9 }],
      ["C", { paid: 3, received: 0 }],
    ]);
    const s = pnlSummary(basis, new Map([["A", 12], ["C", 0]]));
    expect(s.byMarket.get("A")).toBe(2);
    expect(s.byMarket.get("C")).toBe(-3);
    expect(s.byMarket.has("B")).toBe(false);
    expect(s).toMatchObject({ held: -1, closed: 4, total: 3 });
  });

  it("the fixture round trip lost a little to fees", () => {
    const b = costBasis(flows).get(fx.market)!;
    expect(b.trades).toBe(2);
    expect(pnlOf(b, 0)).toBeLessThan(0);
    expect(pnlOf(b, 0)).toBeGreaterThan(-1);
  });
});
