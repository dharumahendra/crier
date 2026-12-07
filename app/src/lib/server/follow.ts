import type { KvStore } from "./kv";

/** B3: who follows whom, as two KV sets kept in step. */
export const FOLLOW_PER_HOUR = 30;
export const MAX_FOLLOWING = 500;

const by = (wallet: string) => `follow:by:${wallet}`;
const of = (caller: string) => `follow:of:${caller}`;

export async function setFollow(kv: KvStore, wallet: string, caller: string, on: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  if (wallet === caller) return { ok: false, error: "You cannot follow yourself." };
  if (on) {
    if (!(await kv.sismember(by(wallet), caller)) && (await kv.scard(by(wallet))) >= MAX_FOLLOWING)
      return { ok: false, error: `You can follow up to ${MAX_FOLLOWING} callers.` };
    await kv.sadd(by(wallet), caller);
    await kv.sadd(of(caller), wallet);
  } else {
    await kv.srem(by(wallet), caller);
    await kv.srem(of(caller), wallet);
  }
  return { ok: true };
}

export const following = (kv: KvStore, wallet: string) => kv.smembers(by(wallet));
export const followerCount = (kv: KvStore, caller: string) => kv.scard(of(caller));
export const followers = (kv: KvStore, caller: string) => kv.smembers(of(caller));

export async function followerCounts(kv: KvStore, callers: string[]): Promise<Record<string, number>> {
  const n = await Promise.all(callers.map((c) => kv.scard(of(c))));
  return Object.fromEntries(callers.map((c, i) => [c, n[i]]));
}
