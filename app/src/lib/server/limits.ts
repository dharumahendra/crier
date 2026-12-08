/**
 * Fixed-window counters for rate limits and budgets. The store lives in kv.ts
 * (Upstash Redis when configured, otherwise in-process memory).
 */
import { getKv, MemoryKv, type CounterStore, type KvStore } from "./kv";

export type { CounterStore, KvStore };
/** In-memory store (tests, dev). */
export const MemoryStore = MemoryKv;
export type MemoryStore = MemoryKv;
export const getStore = getKv;

export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** Client IP behind Vercel/Railway proxies. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}

/**
 * Per-IP, per-minute ceiling for public GETs that cost RPC work per distinct
 * parameter (a wallet), so nobody can burn the keyed RPC's quota by rotating it.
 */
export async function overIpLimit(
  headers: Headers,
  bucket: string,
  perMinute: number,
  opts: { store?: CounterStore; now?: number } = {},
): Promise<boolean> {
  const minute = Math.floor((opts.now ?? Date.now()) / 60_000);
  const n = await (opts.store ?? getStore()).incr(`rl:ip:${bucket}:${clientIp(headers)}:${minute}`, 60);
  return n > perMinute;
}
