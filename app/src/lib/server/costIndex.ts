import "server-only";
import { PublicKey } from "@solana/web3.js";
import { parseWalletFlows, type Flow } from "@crier/core";
import { withRpc } from "./chain";
import { getKv, type KvStore } from "./kv";

/**
 * F3: per-wallet mUSDC flows into Crier markets, kept in KV and grown
 * incrementally (only signatures newer than the last one seen are fetched).
 */
const MAX_SIGS = 200;
const MAX_NEW_TX = 40; // per refresh: the public RPC is slow; the next refresh continues
const FRESH_MS = 30_000;

interface Stored {
  /** Newest signature fully processed. */
  until: string | null;
  flows: Flow[];
  /** When the index last caught up; null = never, or still catching up. */
  at: number | null;
}

type Rpc = {
  signatures(wallet: string, until: string | null): Promise<{ signature: string; err: unknown }[]>;
  transaction(sig: string): Promise<Parameters<typeof parseWalletFlows>[1] | undefined>;
};

const defaultRpc: Rpc = {
  signatures: (wallet, until) =>
    withRpc((c) => c.getSignaturesForAddress(new PublicKey(wallet), { limit: MAX_SIGS, ...(until ? { until } : {}) })),
  transaction: (sig) =>
    withRpc((c) => c.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" })).catch(() => undefined),
};

export async function walletFlows(wallet: string, opts: { kv?: KvStore; rpc?: Rpc; now?: number; markets?: Set<string> } = {}): Promise<Flow[]> {
  const kv = opts.kv ?? getKv();
  const rpc = opts.rpc ?? defaultRpc;
  const now = opts.now ?? Date.now();
  const key = `flows:${wallet}`;
  const prev: Stored = JSON.parse((await kv.getStr(key)) ?? "null") ?? { until: null, flows: [], at: null };
  const pick = (f: Flow[]) => (opts.markets ? f.filter((x) => opts.markets!.has(x.market)) : f);
  if (prev.at !== null && now - prev.at < FRESH_MS) return pick(prev.flows);

  const sigs = await rpc.signatures(wallet, prev.until).catch(() => null);
  if (!sigs) return pick(prev.flows);
  // Oldest first, so `until` only moves past signatures that were processed.
  const todo = sigs.filter((s) => !s.err).reverse();
  const seen = new Set(prev.flows.map((f) => f.signature));
  const flows = [...prev.flows];
  let until = prev.until;
  let complete = true;
  for (const [i, s] of todo.entries()) {
    const tx = i < MAX_NEW_TX ? await rpc.transaction(s.signature) : undefined;
    if (tx === undefined) {
      complete = false; // over budget or RPC error: continue from here next time
      break;
    }
    for (const f of parseWalletFlows(s.signature, tx, wallet)) if (!seen.has(f.signature)) flows.push(f);
    until = s.signature;
  }
  // Caught up: `until` is the newest signature (failed ones included).
  if (complete && sigs.length) until = sigs[0].signature;
  await kv.setStr(key, JSON.stringify({ until, flows, at: complete ? now : null } satisfies Stored), 30 * 86_400);
  return pick(flows);
}
