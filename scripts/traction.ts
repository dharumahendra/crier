/**
 * Full traction count straight from devnet, with the same origin rules as /stats
 * (builder = BUILDER_WALLETS + house caller, self = the caller on their own call,
 * independent = everyone else; copy-vault trades count for the vault's follower).
 * /stats parses at most 60 new transactions per serverless instance per refresh, so
 * after a deploy it stays partial for a while; this script has no such budget.
 *
 *   BUILDER_WALLETS=a,b,c [RPC_URL=...] pnpm tsx traction.ts [out.json]
 */
import { writeFileSync } from "node:fs";
import { Connection, PublicKey } from "@solana/web3.js";
import { DEFAULT_RPC_URL, copyTraderPda, fetchCopyVaults, fetchSnapshot, parseTrades, type Trade } from "@crier/core";

const HOUSE_CALLER = "6tvCZY9cmf8LcthyNegoi3LfTKF9TDL2Sn5TaMxaoT3b";
const rpc = process.env.RPC_URL ?? DEFAULT_RPC_URL;
if (/mainnet/i.test(rpc)) throw new Error("Refusing to run against mainnet. Crier is devnet only.");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function retry<T>(f: () => Promise<T>, tries = 6): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await f();
    } catch (e) {
      if (i >= tries) throw e;
      await sleep(800 * 2 ** i);
    }
  }
}

type Origin = "builder" | "self" | "independent";

async function main() {
  const builders = new Set([HOUSE_CALLER, ...(process.env.BUILDER_WALLETS ?? "").split(",")].map((s) => s.trim()).filter(Boolean));
  const c = new Connection(rpc, "confirmed");
  const snap = await retry(() => fetchSnapshot(c));
  const vaults = await retry(() => fetchCopyVaults(c, {})).catch(() => []);
  const copyTraders = new Map(vaults.map((v) => [copyTraderPda(v.address).toBase58(), v.follower.toBase58()]));

  const trades: (Trade & { caller: string })[] = [];
  let txs = 0;
  for (const call of snap.calls) {
    const sigs = await retry(() => c.getSignaturesForAddress(new PublicKey(call.market), { limit: 1000 }));
    for (const s of sigs) {
      if (s.err) continue;
      const tx = await retry(() => c.getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }));
      txs++;
      for (const t of parseTrades(s.signature, tx)) if (t.market === call.market) trades.push({ ...t, caller: call.caller });
      await sleep(120);
    }
  }

  const blank = () => ({ trades: 0, volumeUsdc: 0, traders: new Set<string>() });
  const by: Record<Origin, ReturnType<typeof blank>> = { builder: blank(), self: blank(), independent: blank() };
  for (const t of trades) {
    const who = copyTraders.get(t.trader) ?? t.trader;
    const o: Origin = builders.has(who) ? "builder" : who === t.caller ? "self" : "independent";
    by[o].trades++;
    by[o].volumeUsdc += t.usdc;
    by[o].traders.add(who);
  }
  const nonBuilder = trades.filter((t) => !builders.has(copyTraders.get(t.trader) ?? t.trader));
  const out = {
    at: new Date().toISOString(),
    rpc: rpc.replace(/api-key=[^&]+/, "api-key=…"),
    calls: {
      total: snap.calls.length,
      settled: snap.calls.filter((x) => x.phase === "resolved").length,
      callers: new Set(snap.calls.map((x) => x.caller)).size,
      nonBuilderCallers: new Set(snap.calls.map((x) => x.caller).filter((x) => !builders.has(x))).size,
    },
    transactionsRead: txs,
    all: { trades: trades.length, volumeUsdc: +trades.reduce((s, t) => s + t.usdc, 0).toFixed(2), traders: new Set(trades.map((t) => copyTraders.get(t.trader) ?? t.trader)).size },
    excludingBuilders: {
      trades: nonBuilder.length,
      volumeUsdc: +nonBuilder.reduce((s, t) => s + t.usdc, 0).toFixed(2),
      traders: new Set(nonBuilder.map((t) => copyTraders.get(t.trader) ?? t.trader)).size,
    },
    byOrigin: Object.fromEntries(
      Object.entries(by).map(([k, v]) => [k, { trades: v.trades, volumeUsdc: +v.volumeUsdc.toFixed(2), traders: v.traders.size }]),
    ),
    builderWallets: builders.size,
  };
  console.log(JSON.stringify(out, null, 1));
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
