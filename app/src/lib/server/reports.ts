import type { KvStore } from "./kv";

/** Distinct wallets holding a position in the call that must report a take before it hides. */
export const REPORTS_TO_HIDE = 3;
const TTL = 30 * 86_400;

/**
 * B4 moderation, sybil-resistant: one count per reporting wallet (signed by the
 * route, which also checks the reporter holds YES or NO in that market).
 */
export async function countReport(
  kv: KvStore,
  r: { call: string; id: string; reporter: string; author: string },
): Promise<"own" | "duplicate" | "counted" | "hidden"> {
  if (r.reporter === r.author) return "own";
  if (!(await kv.setNx(`report:${r.call}:${r.id}:${r.reporter}`, "1", TTL))) return "duplicate";
  if ((await kv.incr(`reports:${r.call}:${r.id}`, TTL)) < REPORTS_TO_HIDE) return "counted";
  await kv.sadd(`takes:hidden:${r.call}`, r.id);
  return "hidden";
}
