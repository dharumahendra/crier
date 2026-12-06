import "server-only";
import { Connection } from "@solana/web3.js";
import { fetchSnapshot, type CallView, type CallerRecord } from "@crier/core";
import { cached } from "./cache";

const PRIMARY = process.env.RPC_URL ?? process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
/** Keyless devnet fallbacks, used only when the primary rate-limits or fails. */
const FALLBACKS = (process.env.RPC_FALLBACK_URLS ?? "https://api.devnet.solana.com,https://solana-devnet.api.onfinality.io/public")
  .split(",")
  .map((s) => s.trim())
  .filter((u) => u && u !== PRIMARY);

for (const u of [PRIMARY, ...FALLBACKS]) if (/mainnet/i.test(u)) throw new Error("Crier is devnet only.");

/** Every devnet RPC the server may use, primary first (also used by /api/rpc). */
export const RPC_URLS = [PRIMARY, ...FALLBACKS];

const make = (url: string) => new Connection(url, { commitment: "confirmed", disableRetryOnRateLimit: true });
const connections = [PRIMARY, ...FALLBACKS].map(make);

/** Primary connection (sends and simulations). */
export const serverConnection = connections[0];

/** Run a read against the primary RPC, then each fallback on failure. */
export async function withRpc<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const c of connections) {
    try {
      return await fn(c);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

export interface SnapshotDto {
  now: number;
  calls: CallView[];
  callers: Record<string, CallerRecord>;
  /** True when every RPC failed and this is the last good snapshot. */
  stale?: boolean;
}

let lastGood: SnapshotDto | null = null;

/** Cached 10 s; on RPC errors serve the last good snapshot. */
export function getSnapshot(): Promise<SnapshotDto> {
  return cached("snapshot", 10_000, async () => {
    try {
      const s = await withRpc((c) => fetchSnapshot(c));
      lastGood = { now: s.now, calls: s.calls, callers: s.callers };
      return lastGood;
    } catch (e) {
      if (lastGood) return { ...lastGood, stale: true };
      throw e;
    }
  });
}
