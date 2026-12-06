/**
 * Runbook for calls whose Pyth window was missed (spec FR-16, plan T4.4).
 *
 *   CRIER_KEYPAIR=<admin keypair> pnpm tsx admin-resolve-stale.ts            # list + suggested outcomes
 *   CRIER_KEYPAIR=<admin keypair> pnpm tsx admin-resolve-stale.ts --apply    # mark_stale (if needed) + admin_resolve_stale
 *   ... --apply --call <address> --yes-wins true|false                        # override one call
 *
 * The suggestion uses the Coinbase 1-minute close for the minute containing
 * end_ts (Pyth's history API is gone and Hermes needs a key). Every applied
 * settlement is appended to docs/stale-log.md with its source and price.
 * Admin-settled calls are labelled publicly and do not count as wins or losses.
 */
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { Transaction } from "@solana/web3.js";
import {
  PM_AMM_PROGRAM_ID,
  buildMarkStaleIx,
  callerAuthorityPda,
  callerProfilePda,
  callPda,
  configPda,
  fetchConfig,
  fetchSnapshot,
  type CallAccount,
} from "@crier/core";
import { explorerTx, setup } from "./lib/env";

const PRODUCTS = { SOL: "SOL-USD", BTC: "BTC-USD" } as const;
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const only = args.includes("--call") ? args[args.indexOf("--call") + 1] : null;
const override = args.includes("--yes-wins") ? args[args.indexOf("--yes-wins") + 1] === "true" : null;

async function referencePrice(call: CallAccount): Promise<number | null> {
  if (!call.asset) return null;
  const start = new Date(Math.floor(call.endTs / 60) * 60 * 1000).toISOString();
  const end = new Date((Math.floor(call.endTs / 60) * 60 + 60) * 1000).toISOString();
  const r = await fetch(`https://api.exchange.coinbase.com/products/${PRODUCTS[call.asset]}/candles?granularity=60&start=${start}&end=${end}`, {
    headers: { "user-agent": "crier-devnet-runbook" },
  });
  if (!r.ok) return null;
  const rows = (await r.json()) as [number, number, number, number, number, number][];
  const row = rows.find((x) => x[0] === Math.floor(call.endTs / 60) * 60) ?? rows[0];
  return row ? row[4] : null;
}

async function main() {
  const { connection, wallet, program } = setup();
  const config = await fetchConfig(connection);
  if (!config.admin.equals(wallet.publicKey)) throw new Error("CRIER_KEYPAIR is not the Crier admin.");
  const now = Math.floor(Date.now() / 1000);
  const snap = await fetchSnapshot(connection, now);
  const candidates = [...snap.raw.calls.entries()].filter(
    ([addr, c]) =>
      (!only || addr === only) && (c.status === "stale" || (c.status === "open" && now >= c.endTs + config.voidAfter)),
  );
  if (candidates.length === 0) {
    console.log("No stale or voidable calls.");
    return;
  }
  for (const [addr, call] of candidates) {
    const ref = await referencePrice(call);
    const suggested = ref === null ? null : call.direction === "above" ? ref > call.target : ref < call.target;
    const yesWins = override ?? suggested;
    console.log(
      `${addr} ${call.asset} ${call.direction} ${call.target} end ${new Date(call.endTs * 1000).toISOString()} status=${call.status} ` +
        `coinbase=${ref ?? "n/a"} suggested=${suggested === null ? "n/a" : suggested ? "YES" : "NO"}`,
    );
    if (!apply) continue;
    if (yesWins === null) {
      console.log("  skipped: no reference price; pass --call and --yes-wins");
      continue;
    }
    if (call.status === "open") {
      const ix = await buildMarkStaleIx({ connection, program, pm: undefined as never }, { call });
      const sig = await program.provider.sendAndConfirm!(new Transaction().add(ix));
      console.log(`  mark_stale ${explorerTx(sig)}`);
    }
    const sig = await program.methods
      .adminResolveStale(yesWins)
      .accountsPartial({
        admin: wallet.publicKey,
        config: configPda(),
        call: callPda(call.pmMarket),
        callerProfile: callerProfilePda(call.caller),
        callerAuthority: callerAuthorityPda(call.caller),
        market: call.pmMarket,
        pmAmmProgram: PM_AMM_PROGRAM_ID,
      })
      .rpc();
    console.log(`  admin_resolve_stale ${yesWins ? "YES" : "NO"} ${explorerTx(sig)}`);
    appendFileSync(
      join(__dirname, "..", "docs", "stale-log.md"),
      `| ${new Date().toISOString()} | ${addr} | ${call.asset} ${call.direction} ${call.target} | ${new Date(call.endTs * 1000).toISOString()} | ` +
        `${override !== null ? "manual override" : `Coinbase 1m close ${ref}`} | ${yesWins ? "YES" : "NO"} | ${sig} |\n`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

