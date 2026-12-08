import "server-only";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, copyTraderPda, fetchCopyVaults, parseTrades, parseTxFlows, tokenAmount, toUsdc, totals, type Flow, type Trade } from "@crier/core";
import { cached } from "./cache";
import { getSnapshot, withRpc } from "./chain";
import { getStore } from "./limits";
import { getKv } from "./kv";
import { buildLedger, type Ledger } from "@/lib/ledger";
import { HOUSE_CALLER } from "@/lib/env";
import { buildTape, type TapeItem } from "@/lib/tape";

/** Wallets run by the Crier team (house caller, test runs). Comma-separated in BUILDER_WALLETS. */
export const BUILDER_WALLETS = new Set(
  [HOUSE_CALLER, ...(process.env.BUILDER_WALLETS ?? "").split(",")].map((s) => s.trim()).filter(Boolean),
);

/** Parsed trades by signature; grows incrementally (public RPC friendly). */
const parsed = new Map<string, Trade[]>();
const MAX_NEW_TX_PER_REFRESH = 60;
/** mUSDC flows per wallet from the same transactions (D1 season P&L). */
const flowsBySig = new Map<string, (Flow & { wallet: string })[]>();

function ingest(sig: string, tx: Parameters<typeof parseTrades>[1]) {
  parsed.set(sig, parseTrades(sig, tx));
  flowsBySig.set(sig, parseTxFlows(sig, tx));
}

/** Flows on the given markets, after parsing what is new (same budget as stats). */
export async function marketFlows(markets: string[]): Promise<{ flows: (Flow & { wallet: string })[]; complete: boolean }> {
  const { complete } = await refreshTrades(markets);
  const set = new Set(markets);
  return { flows: [...flowsBySig.values()].flat().filter((f) => set.has(f.market)), complete };
}

/** `complete`: every signature of these markets is parsed (no budget cut, no RPC error). */
async function refreshTrades(markets: string[]): Promise<{ trades: Trade[]; complete: boolean }> {
  let budget = MAX_NEW_TX_PER_REFRESH;
  let complete = true;
  for (const m of markets) {
    const sigs = await withRpc((c) => c.getSignaturesForAddress(new PublicKey(m), { limit: 1000 })).catch(() => null);
    if (!sigs) {
      complete = false;
      continue;
    }
    for (const s of sigs) {
      if (parsed.has(s.signature)) continue;
      if (s.err) {
        parsed.set(s.signature, []);
        continue;
      }
      if (budget-- <= 0) {
        complete = false;
        break;
      }
      const tx = await withRpc((c) =>
        c.getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }),
      ).catch(() => undefined);
      if (tx !== undefined) ingest(s.signature, tx);
      else complete = false;
    }
  }
  const set = new Set(markets);
  return { trades: [...parsed.values()].flat().filter((t) => set.has(t.market)), complete };
}

/** Newest trades of the given markets only (few signatures each), sharing the parse cache. */
async function recentTrades(markets: string[], perMarket: number, budget: number): Promise<Trade[]> {
  const out: Trade[] = [];
  for (const m of markets) {
    const sigs = await withRpc((c) => c.getSignaturesForAddress(new PublicKey(m), { limit: perMarket })).catch(() => []);
    for (const s of sigs) {
      if (!parsed.has(s.signature)) {
        if (s.err) parsed.set(s.signature, []);
        else if (budget-- > 0) {
          const tx = await withRpc((c) =>
            c.getTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }),
          ).catch(() => undefined);
          if (tx !== undefined) ingest(s.signature, tx);
        }
      }
      out.push(...(parsed.get(s.signature) ?? []));
    }
  }
  return out;
}

export interface TapeDto {
  items: TapeItem[];
  /** Trades seen in the last 24 h (the tape hides itself below MIN_TAPE_TRADES). */
  lastDay: number;
}

/** A2: recent trades for the tape; all calls active in the last day, or one market. Cached 10 s. */
export function getTape(market?: string): Promise<TapeDto> {
  return cached(`tape:${market ?? "all"}`, 10_000, async () => {
    const snap = await getSnapshot();
    const now = Math.floor(Date.now() / 1000);
    const markets = market
      ? snap.calls.filter((c) => c.market === market).map((c) => c.market)
      : snap.calls.filter((c) => c.endTs > now - 86_400).map((c) => c.market);
    const trades = await recentTrades(markets, market ? 25 : 10, 40);
    const items = buildTape(trades, snap.calls, BUILDER_WALLETS, market ? 8 : 20);
    return { items, lastDay: trades.filter((t) => t.blockTime !== null && t.blockTime > now - 86_400).length };
  });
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
    const { trades } = await refreshTrades(markets);
    const t = totals(trades);
    const store = getStore();
    let burner = 0;
    let connected = 0;
    const kinds = new Map<string, "burner" | "connected">();
    for (const w of t.traders) {
      // The burner tag is signed by the wallet itself; the connected one is not, so burner wins.
      if ((await store.get(`wkind:burner:${w}`)) > 0) {
        burner++;
        kinds.set(w, "burner");
      } else if ((await store.get(`wkind:connected:${w}`)) > 0) {
        connected++;
        kinds.set(w, "connected");
      }
    }
    const vaults = await withRpc((c) => fetchCopyVaults(c, {})).catch(() => []);
    const copyTraders = new Map(vaults.map((v) => [copyTraderPda(v.address).toBase58(), v.follower.toBase58()]));
    // Closed vaults vanish from chain: remember each trader PDA so its old trades keep their label.
    const kv = getKv();
    for (const [pda, follower] of copyTraders) await kv.setStr(`copytrader:${pda}`, follower);
    for (const w of t.traders) {
      if (copyTraders.has(w) || kinds.has(w)) continue;
      const follower = await kv.getStr(`copytrader:${w}`);
      if (follower) copyTraders.set(w, follower);
    }
    const ledger = buildLedger(trades, snap.calls, { builders: BUILDER_WALLETS, kinds, copyTraders });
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
