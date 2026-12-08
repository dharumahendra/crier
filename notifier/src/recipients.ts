import type { KvStore } from "@crier/core";
import type { NotifyEvent } from "./events";
import type { Holding } from "./messages";

/** Keys shared with the app (B3 follow sets) and the bot (Telegram links). */
export const K = {
  followersOf: (caller: string) => `follow:of:${caller}`,
  followingBy: (wallet: string) => `follow:by:${wallet}`,
  chatOf: (wallet: string) => `tg:wallet:${wallet}`,
  walletOf: (chat: string) => `tg:chat:${chat}`,
  linked: "tg:wallets",
  linkCode: (code: string) => `tglink:${code}`,
  /** Chats that asked to hear when mainnet opens (Mainnet popup, `/start mainnet`). */
  mainnetWaitlist: "tg:mainnet-waitlist",
  sent: (type: string, call: string, wallet: string) => `tgsent:${type}:${call}:${wallet}`,
  /** "Mute 24h" button: set with a 24 h TTL. */
  muted: (chat: string) => `tg:muted:${chat}`,
};

export interface Recipient {
  wallet: string;
  chat: string;
  holding?: Holding;
  follower: boolean;
}

/**
 * Linked wallets that should hear about an event:
 * created → followers of the caller; ending → holders and followers; resolved → holders.
 * `holdings` returns YES/NO (human units) of the given wallets in the call's market.
 */
export async function recipientsFor(
  kv: KvStore,
  e: NotifyEvent,
  holdings: (market: string, wallets: string[]) => Promise<Map<string, Holding>>,
): Promise<Recipient[]> {
  const linked = await kv.smembers(K.linked);
  if (linked.length === 0) return [];
  const followers = new Set(await kv.smembers(K.followersOf(e.call.caller)));
  const held = e.type === "call_created" ? new Map<string, Holding>() : await holdings(e.call.market, linked);
  const out: Recipient[] = [];
  for (const wallet of linked) {
    if (wallet === e.call.caller && e.type === "call_created") continue;
    const h = held.get(wallet);
    const holds = !!h && (h.yes > 0 || h.no > 0);
    const follower = followers.has(wallet);
    const wanted = e.type === "call_created" ? follower : e.type === "call_ending" ? holds || follower : holds;
    if (!wanted) continue;
    const chat = await kv.getStr(K.chatOf(wallet));
    if (!chat || (await kv.getStr(K.muted(chat)))) continue;
    // At most one message per wallet, call and event type.
    if (!(await kv.setNx(K.sent(e.type, e.call.address, wallet), "1", 14 * 86_400))) continue;
    out.push({ wallet, chat, holding: h, follower });
  }
  return out;
}
