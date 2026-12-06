import type { CallAccount } from "./accounts";

export type ResolveDecision = "skip" | "wait-end" | "wait-price" | "resolve" | "missed";

/**
 * What a keeper should do for one call given the current sponsor price
 * account. Mirrors resolve_call: publish_time in [end_ts, end_ts + max_publish_delay].
 */
export function resolveDecision(
  call: Pick<CallAccount, "endTs" | "status">,
  price: { publishTime: number },
  now: number,
  maxPublishDelay: number,
): ResolveDecision {
  if (call.status !== "open") return "skip";
  if (now < call.endTs) return "wait-end";
  if (price.publishTime < call.endTs) return "wait-price";
  if (price.publishTime <= call.endTs + maxPublishDelay) return "resolve";
  return "missed";
}

/** Program errors that mean "someone else already did it": not a failure. */
export function isAlreadyResolved(text: string): boolean {
  return /CallNotOpen|AlreadyResolved|MarketResolved|already resolved/i.test(text);
}
