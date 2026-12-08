import "server-only";
import { PublicKey } from "@solana/web3.js";
import { createClients, fetchBalances, fetchCallView, type CallView } from "@crier/core";
import { getKv } from "./kv";
import { getSnapshot, serverConnection, withRpc } from "./chain";
import { sideFromBalance, thesisMatches } from "@/lib/takes";

/** B4 storage. thesis:<call> (verified against the on-chain hash), takes:<call> (newest first, max 200). */
export const MAX_TAKES = 200;
export const ADMIN_WALLETS = new Set((process.env.ADMIN_WALLETS ?? "").split(",").map((s) => s.trim()).filter(Boolean));

export interface Take {
  id: string;
  wallet: string;
  text: string;
  side: "back" | "fade" | "none";
  holding: string;
  ts: number;
  /** Written by the call's caller. */
  caller: boolean;
}

const clients = createClients(serverConnection);

/** From the cached snapshot, or straight from chain for a call made seconds ago. */
export async function findCall(address: string): Promise<CallView | null> {
  const snap = await getSnapshot().catch(() => null);
  const hit = snap?.calls.find((c) => c.address === address);
  if (hit) return hit;
  try {
    return (await withRpc((c) => fetchCallView(c, new PublicKey(address))))?.call ?? null;
  } catch {
    return null;
  }
}

export async function getThesis(call: string): Promise<string | null> {
  return getKv().getStr(`thesis:${call}`);
}

/** Stored only when the text hashes to the call's on-chain thesis_hash. */
export async function saveThesis(call: CallView, text: string): Promise<boolean> {
  if (!(await thesisMatches(text, call.thesisHash))) return false;
  await getKv().setStr(`thesis:${call.address}`, text);
  return true;
}

export async function writerSide(call: CallView, wallet: string) {
  const balances = await withRpc((c) => fetchBalances(c, clients, new PublicKey(wallet), [call.market]));
  const b = balances.get(call.market)!;
  return sideFromBalance(b.yesRaw, b.noRaw);
}

export async function addTake(call: CallView, wallet: string, text: string): Promise<Take> {
  const kv = getKv();
  const { side, holding } = await writerSide(call, wallet);
  const take: Take = {
    id: globalThis.crypto.randomUUID().slice(0, 12),
    wallet,
    text,
    side,
    holding,
    ts: Math.floor(Date.now() / 1000),
    caller: wallet === call.caller,
  };
  await kv.lpush(`takes:${call.address}`, JSON.stringify(take));
  await kv.ltrim(`takes:${call.address}`, 0, MAX_TAKES - 1);
  return take;
}

export async function listTakes(call: string): Promise<Take[]> {
  const kv = getKv();
  const [raw, hidden] = await Promise.all([kv.lrange(`takes:${call}`, 0, MAX_TAKES - 1), kv.smembers(`takes:hidden:${call}`)]);
  const hide = new Set(hidden);
  return raw.flatMap((r) => {
    try {
      const t = JSON.parse(r) as Take;
      return hide.has(t.id) ? [] : [t];
    } catch {
      return [];
    }
  });
}

/** The take with this id (hidden or not), for its author. */
export async function findTake(call: string, id: string): Promise<Take | null> {
  const raw = await getKv().lrange(`takes:${call}`, 0, MAX_TAKES - 1);
  for (const r of raw) {
    try {
      const t = JSON.parse(r) as Take;
      if (t.id === id) return t;
    } catch {
      /* skip */
    }
  }
  return null;
}

export async function hideTake(call: string, id: string): Promise<void> {
  await getKv().sadd(`takes:hidden:${call}`, id);
}
