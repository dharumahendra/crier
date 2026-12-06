import "server-only";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, parseTrades, tokenAmount, toUsdc, totals, type Trade } from "@crier/core";
import { cached } from "./cache";
import { getSnapshot, withRpc } from "./chain";
import { getStore } from "./limits";
import { buildLedger, type Ledger } from "@/lib/ledger";
import { HOUSE_CALLER } from "@/lib/env";

/** Wallets run by the Crier team (house caller, test runs). Comma-separated in BUILDER_WALLETS. */
export const BUILDER_WALLETS = new Set(
  [HOUSE_CALLER, ...(process.env.BUILDER_WALLETS ?? "").split(",")].map((s) => s.trim()).filter(Boolean),
);

/** Parsed trades by signature; grows incrementally (public RPC friendly). */
const parsed = new Map<string, Trade[]>();
const MAX_NEW_TX_PER_REFRESH = 60;

async function refreshTrades(markets: string[]): Promise<Trade[]> {
  let budget = MAX_NEW_TX_PER_REFRESH;
  for (const m of markets) {
    const sigs = await withRpc((c) => c.getSignaturesForAddress(new PublicKey(m), { limit: 1000 })).catch(() => []);
    for (const s of sigs) {
      if (parsed.has(s.signature)) continue;
      if (s.err) {
        parsed.set(s.signature, []);
        continue;
      }
      if (budget-- <= 0) break;
      const tx = await withRpc((c) =>
        c.getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }),
      ).catch(() => undefined);
      if (tx !== undefined) parsed.set(s.signature, parseTrades(s.signature, tx));
    }
  }
  const set = new Set(markets);
  return [...parsed.values()].flat().filter((t) => set.has(t.market));
}

export type WalletKind = "burner" | "connected";

export async function markWallet(wallet: string, kind: WalletKind) {
  await getStore().incr(`wkind:${kind}:${wallet}`, 60 * 86_400);
}

export interface StatsDto {
  updatedAt: number;
  calls: { total: number; open: number; settled: number; callers: number };
  traders: { total: number; burner: number; connected: number; other: number };
  trades: number;
  volumeUsdc: number;
  creatorFeesUsdc: number;
  /** True while older history is still being parsed. */
  partial: boolean;
  ledger: Ledger;
}

export function getStats(): Promise<StatsDto> {
  return cached("stats", 60_000, async () => {
    const snap = await getSnapshot();
    const markets = snap.calls.map((c) => c.market);
    const before = parsed.size;
    const trades = await refreshTrades(markets);
    const t = totals(trades);
    const store = getStore();
    let burner = 0;
    let connected = 0;
    const kinds = new Map<string, "burner" | "connected">();
    for (const w of t.traders) {
      if ((await store.get(`wkind:connected:${w}`)) > 0) {
        connected++;
        kinds.set(w, "connected");
      } else if ((await store.get(`wkind:burner:${w}`)) > 0) {
        burner++;
        kinds.set(w, "burner");
      }
    }
    const ledger = buildLedger(trades, snap.calls, { builders: BUILDER_WALLETS, kinds });
    const callers = Object.keys(snap.callers);
    const infos = await withRpc((c) => c.getMultipleAccountsInfo(callers.map((k) => callerAuthorityUsdc(new PublicKey(k)))));
    const unwithdrawn = infos.reduce((s, i) => s + toUsdc(tokenAmount(i?.data) ?? 0n), 0);
    const withdrawn = callers.reduce((s, k) => s + toUsdc(BigInt(snap.callers[k].feesWithdrawn)), 0);
    return {
      updatedAt: Math.floor(Date.now() / 1000),
      calls: {
        total: snap.calls.length,
        open: snap.calls.filter((c) => c.phase === "live").length,
        settled: snap.calls.filter((c) => c.phase === "resolved").length,
        callers: callers.length,
      },
      traders: { total: t.traders.length, burner, connected, other: t.traders.length - burner - connected },
      trades: t.trades,
      volumeUsdc: t.volumeUsdc,
      creatorFeesUsdc: unwithdrawn + withdrawn,
      partial: parsed.size - before >= MAX_NEW_TX_PER_REFRESH,
      ledger,
    };
  });
}
