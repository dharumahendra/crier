/**
 * Crier notifier (F4/A3): Telegram alerts. Polls the on-chain snapshot every
 * 30 s, turns changes into events (diffSnapshots), and messages linked wallets.
 * Holds no Solana keys; a crash never affects resolution (the keeper is separate).
 *
 * Env: TELEGRAM_BOT_TOKEN (a bot of its own, not the keeper's alert bot),
 *      UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (same store as the app),
 *      RPC_URL, SITE_URL, PORT (optional health).
 */
import { createServer } from "node:http";
import { Connection, PublicKey } from "@solana/web3.js";
import { createClients, fetchBalances, fetchSnapshot, MemoryKv, UpstashKv, type KvStore } from "@crier/core";
import { diffSnapshots, type NotifierState } from "./events";
import { messageFor, type Holding, type Reply } from "./messages";
import { recipientsFor } from "./recipients";
import { handleCallback, handleCommand } from "./bot";

const RPC = process.env.RPC_URL ?? "https://api.devnet.solana.com";
if (/mainnet/i.test(RPC)) throw new Error("Crier notifier is devnet only.");
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!TOKEN) throw new Error("Set TELEGRAM_BOT_TOKEN");
const SITE = (process.env.SITE_URL ?? "https://crier-sol.vercel.app").replace(/\/$/, "");
const POLL_MS = 30_000;

const connection = new Connection(RPC, { commitment: "confirmed" });
const clients = createClients(connection);
const kv: KvStore =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new UpstashKv(process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN)
    : new MemoryKv();
if (kv instanceof MemoryKv) console.warn("No Upstash: links made in the app will not reach this process.");

const log = (evt: string, data: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), evt, ...data }));
const api = (method: string, body: unknown) =>
  fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function send(chat: string, msg: Reply) {
  const reply_markup = msg.buttons
    ? { inline_keyboard: msg.buttons.map((row) => row.map((b) => ("url" in b ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.data }))) }
    : undefined;
  const r = await api("sendMessage", { chat_id: chat, text: msg.text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup }).catch(() => null);
  if (r?.status === 403) log("chat_blocked", { chat }); // user blocked the bot: /stop will clean up on their side
  else if (!r?.ok) log("send_fail", { chat, status: r?.status });
}

async function holdings(market: string, wallets: string[]): Promise<Map<string, Holding>> {
  const out = new Map<string, Holding>();
  for (const w of wallets) {
    const b = (await fetchBalances(connection, clients, new PublicKey(w), [market])).get(market)!;
    out.set(w, { yes: Number(b.yesRaw) / 1e6, no: Number(b.noRaw) / 1e6 });
  }
  return out;
}

let lastTick = 0;
async function tick() {
  const snap = await fetchSnapshot(connection);
  const now = Math.floor(Date.now() / 1000);
  const prev = JSON.parse((await kv.getStr("notifier:state")) ?? "null") as NotifierState | null;
  const { events, state } = diffSnapshots(prev, snap.calls, now);
  await kv.setStr("notifier:state", JSON.stringify(state));
  for (const e of events) {
    const to = await recipientsFor(kv, e, holdings);
    for (const r of to) await send(r.chat, messageFor(e, SITE, { holding: r.holding, follower: r.follower }));
    log("event", { type: e.type, call: e.call.address, sent: to.length });
  }
  lastTick = Date.now();
}

async function pollLoop() {
  for (;;) {
    await tick().catch((e) => log("tick_error", { error: String(e).slice(0, 200) }));
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

async function botLoop() {
  let offset = Number((await kv.getStr("notifier:offset")) ?? 0);
  for (;;) {
    try {
      const r = await api("getUpdates", { offset, timeout: 30, allowed_updates: ["message", "callback_query"] });
      const j = (await r.json()) as {
        ok: boolean;
        result?: {
          update_id: number;
          message?: { chat: { id: number; type: string }; text?: string };
          callback_query?: { id: string; data?: string; message?: { chat: { id: number; type: string } } };
        }[];
      };
      if (!j.ok) {
        // 401: wrong TELEGRAM_BOT_TOKEN; 409: a webhook or a second instance is reading updates.
        log("bot_api_error", { status: r.status });
        await new Promise((res) => setTimeout(res, 5_000));
        continue;
      }
      for (const u of j.result ?? []) {
        offset = u.update_id + 1;
        const q = u.callback_query;
        if (q) {
          const chat = q.message?.chat;
          const text = chat?.type === "private" && q.data ? await handleCallback(kv, String(chat.id), q.data) : "Not available here.";
          await api("answerCallbackQuery", { callback_query_id: q.id, text }).catch(() => null);
          if (chat?.type === "private") await send(String(chat.id), { text });
          continue;
        }
        const m = u.message;
        if (!m?.text || m.chat.type !== "private" || !m.text.startsWith("/")) continue;
        const reply = await handleCommand(kv, String(m.chat.id), m.text);
        await send(String(m.chat.id), reply);
      }
      await kv.setStr("notifier:offset", String(offset));
    } catch (e) {
      log("bot_error", { error: String(e).slice(0, 200) });
      await new Promise((r) => setTimeout(r, 5_000));
    }
  }
}

if (process.env.PORT)
  createServer((_q, s) => {
    const ok = Date.now() - lastTick < 5 * POLL_MS;
    s.writeHead(ok ? 200 : 503, { "content-type": "application/json" }).end(JSON.stringify({ ok, lastTick }));
  }).listen(Number(process.env.PORT));

log("start", { rpc: RPC.replace(/\?.*$/, ""), site: SITE });
void pollLoop();
void botLoop();
