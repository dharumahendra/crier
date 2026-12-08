import type { KvStore } from "./kv";

export type Vote = "agree" | "disagree";
const key = (call: string, id: string, v: Vote) => `takes:${v}:${call}:${id}`;

/**
 * Agree / Disagree on a take: one vote per wallet (signed by the route). Voting
 * the other side moves the vote; voting the same side again clears it.
 */
export async function castVote(
  kv: KvStore,
  v: { call: string; id: string; wallet: string; author: string; vote: Vote },
): Promise<Vote | "none" | "own"> {
  if (v.wallet === v.author) return "own";
  const other: Vote = v.vote === "agree" ? "disagree" : "agree";
  if (await kv.sismember(key(v.call, v.id, v.vote), v.wallet)) {
    await kv.srem(key(v.call, v.id, v.vote), v.wallet);
    return "none";
  }
  await kv.srem(key(v.call, v.id, other), v.wallet);
  await kv.sadd(key(v.call, v.id, v.vote), v.wallet);
  return v.vote;
}

export async function voteCounts(kv: KvStore, call: string, ids: string[]): Promise<Record<string, { agree: number; disagree: number }>> {
  const out: Record<string, { agree: number; disagree: number }> = {};
  await Promise.all(
    ids.map(async (id) => {
      const [agree, disagree] = await Promise.all([kv.scard(key(call, id, "agree")), kv.scard(key(call, id, "disagree"))]);
      out[id] = { agree, disagree };
    }),
  );
  return out;
}
