/**
 * D1 season prizes in test mUSDC (devnet only, no real value).
 *
 *   SITE_URL=https://crier-sol.vercel.app CRIER_KEYPAIR=<payer keypair> pnpm tsx season-payout.ts --season 2026-11-30           # dry run
 *   ... --apply                                                                                                                # send
 *
 * Reads the frozen standings from GET /api/season?id=<monday>, pays the top 3
 * callers and top 3 traders (500 / 250 / 100 mUSDC), skipping anyone listed in
 * --skip a,b (wash-trading review). Each payout is appended to docs/season-log.md.
 */
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { PublicKey, Transaction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { MUSDC_DECIMALS, MUSDC_MINT } from "@crier/core";
import { explorerTx, setup } from "./lib/env";

const PRIZES = [500, 250, 100];
const args = process.argv.slice(2);
const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const apply = args.includes("--apply");
const id = arg("--season");
const skip = new Set((arg("--skip") ?? "").split(",").filter(Boolean));
const site = process.env.SITE_URL ?? "https://crier-sol.vercel.app";

interface Frozen {
  season: { id: string; start: number; end: number };
  callers: { caller: string; edgePts: number; settled: number }[];
  traders: { wallet: string; pnl: number; trades: number }[];
}

async function main() {
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(id)) throw new Error("Pass --season YYYY-MM-DD (the Monday the season started).");
  const r = await fetch(`${site}/api/season?id=${id}`);
  if (!r.ok) throw new Error(`No frozen season ${id} at ${site} (${r.status}). It freezes once fully indexed after the week ends.`);
  const s = (await r.json()) as Frozen;
  if (s.season.end > Date.now() / 1000) throw new Error("That season has not ended.");

  const winners = [
    ...s.callers.filter((c) => !skip.has(c.caller)).slice(0, 3).map((c, i) => ({ board: "callers", wallet: c.caller, prize: PRIZES[i], why: `edge ${c.edgePts.toFixed(1)} over ${c.settled} calls` })),
    ...s.traders.filter((t) => !skip.has(t.wallet)).slice(0, 3).map((t, i) => ({ board: "traders", wallet: t.wallet, prize: PRIZES[i], why: `P&L ${t.pnl.toFixed(2)} over ${t.trades} trades` })),
  ];
  console.table(winners);
  const total = winners.reduce((a, w) => a + w.prize, 0);
  console.log(`Total ${total} mUSDC. ${apply ? "Sending…" : "Dry run: add --apply to send."}`);
  if (!apply) return;

  const { connection, wallet } = setup();
  const from = getAssociatedTokenAddressSync(MUSDC_MINT, wallet.publicKey);
  const bal = await connection.getTokenAccountBalance(from);
  if (Number(bal.value.uiAmount ?? 0) < total) throw new Error(`Payer holds ${bal.value.uiAmountString} mUSDC, needs ${total}.`);
  const log = join(__dirname, "..", "docs", "season-log.md");
  for (const w of winners) {
    const to = new PublicKey(w.wallet);
    const toAta = getAssociatedTokenAddressSync(MUSDC_MINT, to, true);
    const tx = new Transaction().add(
      createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, toAta, to, MUSDC_MINT),
      createTransferCheckedInstruction(from, MUSDC_MINT, toAta, wallet.publicKey, BigInt(w.prize) * 10n ** BigInt(MUSDC_DECIMALS), MUSDC_DECIMALS),
    );
    const sig = await connection.sendTransaction(tx, [wallet]);
    await connection.confirmTransaction(sig, "confirmed");
    console.log(`${w.board} ${w.wallet} ${w.prize} → ${explorerTx(sig)}`);
    appendFileSync(log, `| ${id} | ${w.board} | ${w.wallet} | ${w.prize} | ${w.why} | [tx](${explorerTx(sig)}) |\n`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
