/**
 * Daily backup of the social KV (Upstash): follows, theses, takes, ladders,
 * seasons, Telegram links. Rate limits, nonces and caches are left out.
 *
 *   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... pnpm --filter @crier/scripts exec tsx kv-backup.ts
 *       -> target/kv-backup/<YYYY-MM-DD>.json (gitignored)
 *   ... tsx kv-backup.ts --restore target/kv-backup/2026-12-08.json
 *       -> writes back only keys that are missing (never overwrites newer data)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { exportKv, restoreKv, type KvEntry, type RedisCmd } from "@crier/core";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token) throw new Error("Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");

const cmd: RedisCmd = async (...args) => {
  const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(args) });
  const j = (await r.json()) as { result?: unknown; error?: string };
  if (j.error) throw new Error(`${args[0]}: ${j.error}`);
  return j.result;
};

async function main() {
  const i = process.argv.indexOf("--restore");
  if (i > 0) {
    const file = process.argv[i + 1];
    const entries = JSON.parse(readFileSync(file, "utf8")).entries as KvEntry[];
    console.log(await restoreKv(cmd, entries));
    return;
  }
  const entries = await exportKv(cmd);
  const dir = join(__dirname, "..", "target", "kv-backup");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${new Date().toISOString().slice(0, 10)}.json`);
  writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), entries }, null, 1));
  const byPrefix: Record<string, number> = {};
  for (const e of entries) byPrefix[e.key.split(":")[0]] = (byPrefix[e.key.split(":")[0]] ?? 0) + 1;
  console.log(`${entries.length} keys -> ${file}`, byPrefix);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
