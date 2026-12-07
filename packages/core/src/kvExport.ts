/**
 * Export / restore of the social KV (follows, theses, takes, ladders, seasons,
 * Telegram links) through any Redis-protocol command function, e.g. Upstash REST.
 * Rate-limit counters, nonces and caches are skipped: they rebuild by themselves.
 */
export type RedisCmd = (...args: (string | number)[]) => Promise<unknown>;

export type KvEntry =
  | { key: string; type: "string"; value: string; ttl: number }
  | { key: string; type: "set"; value: string[]; ttl: number }
  | { key: string; type: "list"; value: string[]; ttl: number }
  | { key: string; type: "zset"; value: [string, number][]; ttl: number };

/** Ephemeral keys: rebuilt on their own, not worth backing up. */
export const KV_SKIP = [/^nonce:/, /^rl:/, /^relay:/, /^drip:/, /^udrip:/, /^flows:/, /^tgsent:/, /^tglink:/, /^notifier:/];

export async function exportKv(cmd: RedisCmd, opts: { skip?: RegExp[]; count?: number } = {}): Promise<KvEntry[]> {
  const skip = opts.skip ?? KV_SKIP;
  const keys = new Set<string>();
  let cursor = "0";
  do {
    const [next, batch] = (await cmd("SCAN", cursor, "COUNT", opts.count ?? 500)) as [string, string[]];
    batch.forEach((k) => keys.add(k));
    cursor = String(next);
  } while (cursor !== "0");

  const out: KvEntry[] = [];
  for (const key of [...keys].sort()) {
    if (skip.some((r) => r.test(key))) continue;
    const type = String(await cmd("TYPE", key));
    const ttl = Number(await cmd("TTL", key));
    if (type === "string") out.push({ key, type, value: String(await cmd("GET", key)), ttl });
    else if (type === "set") out.push({ key, type, value: ((await cmd("SMEMBERS", key)) as string[]).sort(), ttl });
    else if (type === "list") out.push({ key, type, value: (await cmd("LRANGE", key, 0, -1)) as string[], ttl });
    else if (type === "zset") {
      const flat = (await cmd("ZRANGE", key, 0, -1, "WITHSCORES")) as string[];
      const pairs: [string, number][] = [];
      for (let i = 0; i < flat.length; i += 2) pairs.push([flat[i], Number(flat[i + 1])]);
      out.push({ key, type, value: pairs, ttl });
    }
  }
  return out;
}

/** Writes entries back (only keys that do not exist, so a restore never clobbers newer data). */
export async function restoreKv(cmd: RedisCmd, entries: KvEntry[]): Promise<{ restored: number; skipped: number }> {
  let restored = 0;
  let skipped = 0;
  for (const e of entries) {
    if (Number(await cmd("EXISTS", e.key)) > 0) {
      skipped++;
      continue;
    }
    if (e.type === "string") await cmd("SET", e.key, e.value);
    else if (e.type === "set") for (const m of e.value) await cmd("SADD", e.key, m);
    else if (e.type === "list") for (const v of [...e.value].reverse()) await cmd("LPUSH", e.key, v);
    else for (const [m, s] of e.value) await cmd("ZADD", e.key, s, m);
    if (e.ttl > 0) await cmd("EXPIRE", e.key, e.ttl);
    restored++;
  }
  return { restored, skipped };
}
