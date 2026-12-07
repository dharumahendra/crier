import type { VersionedTransactionResponse } from "@solana/web3.js";
import pmIdlJson from "./idl/pm_amm.json";
import { MUSDC_MINT, PM_AMM_PROGRAM_ID } from "./constants";

/**
 * F3: a wallet's mUSDC flows per pm-AMM market, from its own transactions.
 * Swaps, claims and pair redemptions count; LP deposits and withdrawals do not
 * (that is the caller's liquidity, not a position).
 */
type IdlIx = { name: string; discriminator: number[]; accounts: { name: string }[] };
const IXS = (pmIdlJson as { instructions: IdlIx[] }).instructions;
const disc = (name: string) => Buffer.from(IXS.find((i) => i.name === name)!.discriminator);
const COUNTED = new Map<string, "swap" | "claim" | "redeem">([
  [disc("swap").toString("hex"), "swap"],
  [disc("claim_winnings").toString("hex"), "claim"],
  [disc("redeem_pair").toString("hex"), "redeem"],
]);
const LP = new Set(["deposit_liquidity", "withdraw_liquidity", "claim_lp_residuals"].map((n) => disc(n).toString("hex")));

export interface Flow {
  signature: string;
  ts: number | null;
  market: string;
  kind: "swap" | "claim" | "redeem";
  /** mUSDC the wallet paid (>= 0). */
  usdcIn: number;
  /** mUSDC the wallet received (>= 0). */
  usdcOut: number;
}

/** Flows of every wallet that swapped, claimed or redeemed in this tx. */
export function parseTxFlows(signature: string, tx: VersionedTransactionResponse | null): (Flow & { wallet: string })[] {
  if (!tx || tx.meta?.err) return [];
  const msg = tx.transaction.message;
  const keys = msg.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses }).keySegments().flat();
  const signers = new Set<string>();
  for (const ix of msg.compiledInstructions) {
    if (!keys[ix.programIdIndex]?.equals(PM_AMM_PROGRAM_ID)) continue;
    if (COUNTED.has(Buffer.from(ix.data).subarray(0, 8).toString("hex"))) signers.add(keys[ix.accountKeyIndexes[0]].toBase58());
  }
  return [...signers].flatMap((wallet) => parseWalletFlows(signature, tx, wallet).map((f) => ({ ...f, wallet })));
}

export function parseWalletFlows(signature: string, tx: VersionedTransactionResponse | null, wallet: string): Flow[] {
  if (!tx || tx.meta?.err) return [];
  const msg = tx.transaction.message;
  const keys = msg.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses }).keySegments().flat();
  const hits: { market: string; kind: Flow["kind"] }[] = [];
  for (const ix of msg.compiledInstructions) {
    if (!keys[ix.programIdIndex]?.equals(PM_AMM_PROGRAM_ID)) continue;
    const d = Buffer.from(ix.data).subarray(0, 8).toString("hex");
    if (LP.has(d)) return []; // a create or an LP exit: not a position flow
    const kind = COUNTED.get(d);
    if (!kind || keys[ix.accountKeyIndexes[0]]?.toBase58() !== wallet) continue;
    hits.push({ market: keys[ix.accountKeyIndexes[1]].toBase58(), kind });
  }
  const markets = [...new Set(hits.map((h) => h.market))];
  if (markets.length !== 1) return []; // none, or several markets in one tx (cannot split the mUSDC)
  type Balances = NonNullable<VersionedTransactionResponse["meta"]>["preTokenBalances"];
  const bal = (list: Balances) => Number(list?.find((b) => b.owner === wallet && b.mint === MUSDC_MINT.toBase58())?.uiTokenAmount.uiAmount ?? 0);
  const delta = bal(tx.meta?.postTokenBalances) - bal(tx.meta?.preTokenBalances);
  return [
    {
      signature,
      ts: tx.blockTime ?? null,
      market: markets[0],
      kind: hits.some((h) => h.kind === "claim") ? "claim" : hits.some((h) => h.kind === "redeem") ? "redeem" : "swap",
      usdcIn: delta < 0 ? -delta : 0,
      usdcOut: delta > 0 ? delta : 0,
    },
  ];
}

export interface CostBasis {
  /** mUSDC paid into this market. */
  paid: number;
  /** mUSDC taken out (sells, claims, redemptions). */
  received: number;
  trades: number;
  firstTs: number | null;
  lastTs: number | null;
}

export function costBasis(flows: Flow[]): Map<string, CostBasis> {
  const out = new Map<string, CostBasis>();
  for (const f of flows) {
    const c = out.get(f.market) ?? { paid: 0, received: 0, trades: 0, firstTs: null, lastTs: null };
    c.paid += f.usdcIn;
    c.received += f.usdcOut;
    c.trades += f.kind === "swap" ? 1 : 0;
    if (f.ts !== null) {
      c.firstTs = c.firstTs === null ? f.ts : Math.min(c.firstTs, f.ts);
      c.lastTs = c.lastTs === null ? f.ts : Math.max(c.lastTs, f.ts);
    }
    out.set(f.market, c);
  }
  return out;
}

export interface PnlSummary {
  /** P&L per market still held (keyed by market). */
  byMarket: Map<string, number>;
  /** Sum over markets still held, valued now. */
  held: number;
  /** Sum over markets fully exited or claimed. */
  closed: number;
  total: number;
}

/**
 * A1 stage 2. `held` gives each held market's value now (mark, claimable, or 0
 * for a lost or stale position); markets with flows but nothing held are closed.
 */
export function pnlSummary(basis: Map<string, Pick<CostBasis, "paid" | "received">>, held: Map<string, number>): PnlSummary {
  const byMarket = new Map<string, number>();
  let h = 0;
  let closed = 0;
  for (const [market, c] of basis) {
    if (held.has(market)) {
      const v = pnlOf(c, held.get(market)!);
      byMarket.set(market, v);
      h += v;
    } else closed += pnlOf(c, 0);
  }
  return { byMarket, held: h, closed, total: h + closed };
}

/** Total P&L of a market position: what came out, plus what is still held at today's value, minus what went in. */
export function pnlOf(c: Pick<CostBasis, "paid" | "received">, valueNow: number): number {
  return c.received + valueNow - c.paid;
}
