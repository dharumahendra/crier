import "server-only";
import { SIGNED_ACTION_WINDOW_SECS, verifySignedAction, type SignedAction } from "@crier/core";
import type { KvStore } from "./kv";

export type SignedCheck = { ok: true; wallet: string; payload: unknown } | { ok: false; status: number; error: string };

/**
 * F2: verify a signed action from a request body and burn its nonce, so the
 * same signature cannot be replayed. Optional rate limit per wallet per hour.
 */
export async function checkSigned(
  kv: KvStore,
  body: unknown,
  action: string,
  opts: { perHour?: number; now?: number } = {},
): Promise<SignedCheck> {
  const a = body as SignedAction;
  if (!a || typeof a !== "object") return { ok: false, status: 400, error: "Bad request." };
  const v = await verifySignedAction(a, action, opts.now);
  if (!v.ok) return { ok: false, status: 401, error: v.error };
  if (!(await kv.setNx(`nonce:${a.wallet}:${a.nonce}`, "1", SIGNED_ACTION_WINDOW_SECS * 2)))
    return { ok: false, status: 409, error: "This signature was already used." };
  if (opts.perHour) {
    const hour = Math.floor((opts.now ?? Date.now() / 1000) / 3600);
    if ((await kv.incr(`rl:${action}:${a.wallet}:${hour}`, 3600)) > opts.perHour)
      return { ok: false, status: 429, error: "Too many requests. Try again later." };
  }
  return { ok: true, wallet: a.wallet, payload: a.payload };
}
