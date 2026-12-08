/**
 * Lists calls that missed the sponsor-feed window (still Open past it) or are
 * Stale: the ones resolve_call_exact (B4) settles. Read-only, no keypair.
 *
 *   pnpm tsx missed-calls.ts
 */
import { Connection } from "@solana/web3.js";
import { DEFAULT_RPC_URL, FEEDS, fetchConfig, fetchSnapshot } from "@crier/core";

async function main() {
  const rpc = process.env.RPC_URL ?? DEFAULT_RPC_URL;
  if (/mainnet/i.test(rpc)) throw new Error("devnet only");
  const c = new Connection(rpc, "confirmed");
  const [config, snap] = await Promise.all([fetchConfig(c), fetchSnapshot(c)]);
  const now = Math.floor(Date.now() / 1000);
  const rows = [...snap.raw.calls.entries()].filter(([, call]) => {
    if (call.status === "stale") return true;
    if (call.status !== "open" || !call.asset) return false;
    const delay = config.feeds.find((f) => f.feedId === call.feedId)?.maxPublishDelay ?? FEEDS[call.asset].maxPublishDelay;
    return now > call.endTs + delay;
  });
  console.log(`missed or stale: ${rows.length}`);
  for (const [addr, call] of rows)
    console.log(`${addr}  ${call.asset}  ${call.status}  ended ${new Date(call.endTs * 1000).toISOString()}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
