/**
 * Crier keeper: resolves calls the moment the Pyth sponsor account publishes
 * inside the window [end_ts, end_ts + max_publish_delay], and marks calls
 * stale once void_after has passed. Also cranks copy-back vaults and caller
 * stakes (VAULT_JOBS=0 turns that off). Anyone can do this; the keeper just
 * makes sure it happens on time. Devnet only.
 *
 * Env: KEEPER_SECRET_KEY (JSON byte array) or KEEPER_KEYPAIR (path),
 *      RPC_URL, RPC_FALLBACK_URLS (comma list), TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID (optional), PORT (optional health).
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import {
  FEEDS,
  buildMarkStaleIx,
  buildResolveIx,
  createClients,
  decodePriceUpdateV2,
  fetchConfig,
  fetchSnapshot,
  isAlreadyResolved,
  resolveDecision,
  type AssetSymbol,
  type CallAccount,
  type ConfigAccount,
} from "@crier/core";
import { maybeHouseCall } from "./house";
import { runVaultJobs } from "./vaults";
import { sendOnce } from "./send";
import { claimAll, postFaucet, refillWallets, REFILL_MS } from "./refill";

const PRIMARY = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const FALLBACKS = (process.env.RPC_FALLBACK_URLS ?? "https://api.devnet.solana.com").split(",").map((s) => s.trim()).filter(Boolean);
const URLS = [...new Set([PRIMARY, ...FALLBACKS])];
if (URLS.some((u) => /mainnet/i.test(u))) throw new Error("Crier keeper is devnet only.");
const conns = URLS.map((u) => new Connection(u, { commitment: "confirmed", disableRetryOnRateLimit: true }));

const SCAN_MS = 15_000;
const TICK_MS = 2_000;

function loadKeeper(): Keypair {
  const raw = process.env.KEEPER_SECRET_KEY ?? (process.env.KEEPER_KEYPAIR ? readFileSync(process.env.KEEPER_KEYPAIR, "utf8") : null);
  if (!raw) throw new Error("Set KEEPER_SECRET_KEY or KEEPER_KEYPAIR");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
}
const keeper = loadKeeper();

const log = (evt: string, data: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), evt, ...data }));

async function alert(text: string) {
  log("alert", { text });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: `Crier keeper: ${text}` }),
  }).catch(() => {});
}

/** Try each RPC in turn (TC-K02). */
async function withRpc<T>(fn: (c: Connection) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const c of conns) {
    try {
      return await fn(c);
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function send(ixs: TransactionInstruction[], label: string, call: string): Promise<"ok" | "done-by-other" | "failed"> {
  const r = await sendOnce(conns, ixs, keeper);
  const detail = r.attempts.join(" | ").slice(0, 800);
  if (r.status === "ok") {
    log(`${label}_ok`, { call, sig: r.sig, ...(detail ? { retried: detail } : {}) });
    return "ok";
  }
  if (r.status === "rejected" && isAlreadyResolved(detail)) {
    log(`${label}_already`, { call });
    return "done-by-other";
  }
  log(`${label}_error`, { call, status: r.status, sig: r.sig, error: detail });
  return "failed";
}

const clients = createClients(conns[0]);
let config: ConfigAccount | null = null;
/** Open calls that end within the next scan or have ended. */
const watch = new Map<string, CallAccount>();
const inflight = new Set<string>();
let houseBusy = false;
let vaultBusy = false;
const alerted = new Set<string>();
const stats = { resolved: 0, staled: 0, lastScan: 0, lastTick: 0 };

async function scan() {
  try {
    config = await withRpc((c) => fetchConfig(c));
    const snap = await withRpc((c) => fetchSnapshot(c));
    const now = Math.floor(Date.now() / 1000);
    watch.clear();
    for (const [addr, call] of snap.raw.calls) {
      if (call.status === "open" && call.endTs - now <= SCAN_MS / 1000 + 5) watch.set(addr, call);
    }
    stats.lastScan = now;
    if (process.env.HOUSE_CALLS === "1" && !houseBusy) {
      houseBusy = true;
      maybeHouseCall({ conn: conns[0], clients, keeper, log }, snap.raw.calls.values())
        .catch((e) => log("house_error", { error: String(e).slice(0, 300) }))
        .finally(() => (houseBusy = false));
    }
    if (process.env.VAULT_JOBS !== "0" && !vaultBusy && config) {
      vaultBusy = true;
      runVaultJobs({ conn: conns[0], clients, keeper, config, send, log }, snap.raw.calls)
        .catch((e) => log("vault_error", { error: String(e).slice(0, 300) }))
        .finally(() => (vaultBusy = false));
    }
    if (watch.size) log("scan", { watching: watch.size, open: [...snap.raw.calls.values()].filter((c) => c.status === "open").length });
  } catch (e) {
    log("scan_error", { error: String(e).slice(0, 300) });
  }
}

async function tick() {
  if (!config || watch.size === 0) return;
  const now = Math.floor(Date.now() / 1000);
  const due = [...watch.entries()].filter(([, c]) => c.endTs <= now);
  if (due.length === 0) return;
  const assets = [...new Set(due.map(([, c]) => c.asset).filter(Boolean))] as AssetSymbol[];
  let prices: Record<string, number>;
  try {
    const infos = await withRpc((c) => c.getMultipleAccountsInfo(assets.map((a) => FEEDS[a].priceAccount), "confirmed"));
    prices = Object.fromEntries(assets.map((a, i) => [a, infos[i] ? decodePriceUpdateV2(infos[i]!.data).publishTime : 0]));
  } catch (e) {
    log("price_error", { error: String(e).slice(0, 200) });
    return;
  }
  stats.lastTick = now;
  for (const [addr, call] of due) {
    if (inflight.has(addr) || !call.asset) continue;
    const feed = config.feeds.find((f) => f.priceAccount.equals(FEEDS[call.asset!].priceAccount));
    const delay = feed?.maxPublishDelay ?? FEEDS[call.asset].maxPublishDelay;
    const d = resolveDecision(call, { publishTime: prices[call.asset] }, now, delay);
    if (d === "resolve") {
      inflight.add(addr);
      void (async () => {
        const ix = await buildResolveIx(clients, { call, resolver: keeper.publicKey });
        const r = await send([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), ix], "resolve", addr);
        if (r !== "failed") {
          watch.delete(addr);
          if (r === "ok") stats.resolved++;
        }
        inflight.delete(addr);
      })();
    } else if (d === "missed") {
      if (!alerted.has(addr)) {
        alerted.add(addr);
        await alert(`window missed for ${addr} (${call.asset} end ${new Date(call.endTs * 1000).toISOString()}); it will need mark_stale + admin settlement`);
      }
      if (now >= call.endTs + config.voidAfter && !inflight.has(addr)) {
        inflight.add(addr);
        const ix = await buildMarkStaleIx(clients, { call });
        const r = await send([ix], "mark_stale", addr);
        if (r !== "failed") {
          watch.delete(addr);
          if (r === "ok") stats.staled++;
        }
        inflight.delete(addr);
      }
    }
  }
}

async function main() {
  log("start", { keeper: keeper.publicKey.toBase58(), rpcs: URLS.length });
  const bal = await withRpc((c) => c.getBalance(new PublicKey(keeper.publicKey)));
  if (bal < 100_000_000) await alert(`keeper balance low: ${bal / 1e9} SOL`);
  await scan();
  setInterval(scan, SCAN_MS);
  setInterval(() => void tick(), TICK_MS);
  const refill = refillWallets(process.env.FAUCET_REFILL, keeper.publicKey.toBase58());
  if (refill.length) {
    const run = () =>
      claimAll(refill, postFaucet).then((rs) => rs.forEach((r) => log(r.ok ? "refill_ok" : "refill_skip", { ...r })));
    void run();
    setInterval(() => void run(), REFILL_MS);
  }
  if (process.env.PORT) {
    createServer((_, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, watching: watch.size, ...stats }));
    }).listen(Number(process.env.PORT));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
