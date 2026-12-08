import { PublicKey } from "@solana/web3.js";
import type { KvStore } from "@crier/core";
import { K } from "./recipients";
import { esc, type Reply } from "./messages";

const HELP = [
  "Crier alerts (Solana devnet, test mUSDC).",
  "/follow <wallet> - alerts when that caller posts a call",
  "/unfollow <wallet>",
  "/list - callers you follow",
  "/stop - unlink this chat and stop all alerts",
  "Link your wallet from your portfolio page: Notify me on Telegram.",
].join("\n");

const isKey = (s: string | undefined): s is string => {
  try {
    return !!s && new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
};
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const MUTE_SECS = 86_400;

/** "Linked" card with Mute 24h and Unlink buttons. */
const linkedReply = (wallet: string): Reply => ({
  text: `✅ <b>Linked to ${short(wallet)}</b>\nYou’ll get settle results, claimables and new calls from callers you follow. Devnet only — mUSDC has no real value.\n\n${esc(HELP)}`,
  buttons: [
    [
      { text: "Mute 24h", data: "mute" },
      { text: "Unlink", data: "unlink" },
    ],
  ],
});

async function unlink(kv: KvStore, chat: string, wallet: string) {
  await kv.del(K.chatOf(wallet));
  await kv.del(K.walletOf(chat));
  await kv.srem(K.linked, wallet);
}

/** One inline-button press; returns the text to show. */
export async function handleCallback(kv: KvStore, chat: string, data: string): Promise<string> {
  const wallet = await kv.getStr(K.walletOf(chat));
  if (!wallet) return "This chat is not linked.";
  if (data === "mute") {
    await kv.setStr(K.muted(chat), "1", MUTE_SECS);
    return "Muted for 24 hours. Alerts come back on their own.";
  }
  if (data === "unlink") {
    await unlink(kv, chat, wallet);
    return "Unlinked. Send /start with a new link from your portfolio to turn alerts back on.";
  }
  return "Unknown button.";
}

/** One bot command from one chat. */
export async function handleCommand(kv: KvStore, chat: string, text: string): Promise<Reply> {
  const r = await commandText(kv, chat, text);
  return typeof r === "string" ? { text: esc(r) } : r;
}

async function commandText(kv: KvStore, chat: string, text: string): Promise<string | Reply> {
  const [cmdRaw, arg] = text.trim().split(/\s+/, 2);
  const cmd = cmdRaw.replace(/@\w+$/, "").toLowerCase();
  const wallet = await kv.getStr(K.walletOf(chat));

  if (cmd === "/start") {
    if (!arg) return wallet ? linkedReply(wallet) : HELP;
    if (arg === "mainnet") {
      const added = await kv.sadd(K.mainnetWaitlist, chat);
      return added
        ? "Got it. You'll get one message here when Crier mainnet opens. Until then everything runs on devnet with test mUSDC."
        : "You're already on the list. One message when mainnet opens, nothing else.";
    }
    const linked = await kv.getStr(K.linkCode(arg));
    if (!linked) return "That link has expired. Open your portfolio and tap Notify me on Telegram again.";
    await kv.del(K.linkCode(arg));
    if (wallet && wallet !== linked) {
      await kv.del(K.chatOf(wallet));
      await kv.srem(K.linked, wallet);
    }
    const oldChat = await kv.getStr(K.chatOf(linked));
    if (oldChat && oldChat !== chat) await kv.del(K.walletOf(oldChat));
    await kv.setStr(K.chatOf(linked), chat);
    await kv.setStr(K.walletOf(chat), linked);
    await kv.sadd(K.linked, linked);
    return linkedReply(linked);
  }
  if (cmd === "/help") return HELP;
  if (!wallet) return "Link your wallet first: open your Crier portfolio and tap Notify me on Telegram.";

  switch (cmd) {
    case "/stop":
      await unlink(kv, chat, wallet);
      return "Stopped. This chat is unlinked; send /start with a new link to turn alerts back on.";
    case "/list": {
      const f = await kv.smembers(K.followingBy(wallet));
      return f.length ? `You follow ${f.length}:\n${f.map(short).join("\n")}` : "You don't follow anyone yet. /follow <wallet>";
    }
    case "/follow":
    case "/unfollow": {
      if (!isKey(arg)) return `Usage: ${cmd} <caller wallet address>`;
      if (arg === wallet) return "That is your own wallet.";
      if (cmd === "/follow") {
        await kv.sadd(K.followingBy(wallet), arg);
        await kv.sadd(K.followersOf(arg), wallet);
        return `Following ${short(arg)}.`;
      }
      await kv.srem(K.followingBy(wallet), arg);
      await kv.srem(K.followersOf(arg), wallet);
      return `Unfollowed ${short(arg)}.`;
    }
    default:
      return HELP;
  }
}
