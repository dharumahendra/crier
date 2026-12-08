import { PublicKey } from "@solana/web3.js";
import type { KvStore } from "@crier/core";
import { K } from "./recipients";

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

/** One bot command from one chat; returns the reply text. */
export async function handleCommand(kv: KvStore, chat: string, text: string): Promise<string> {
  const [cmdRaw, arg] = text.trim().split(/\s+/, 2);
  const cmd = cmdRaw.replace(/@\w+$/, "").toLowerCase();
  const wallet = await kv.getStr(K.walletOf(chat));

  if (cmd === "/start") {
    if (!arg) return wallet ? `Linked to ${short(wallet)}.\n\n${HELP}` : HELP;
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
    return `Linked to ${short(linked)}. You will hear when your calls are ending or settled, and when callers you follow post.\n\n${HELP}`;
  }
  if (cmd === "/help") return HELP;
  if (!wallet) return "Link your wallet first: open your Crier portfolio and tap Notify me on Telegram.";

  switch (cmd) {
    case "/stop":
      await kv.del(K.chatOf(wallet));
      await kv.del(K.walletOf(chat));
      await kv.srem(K.linked, wallet);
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
