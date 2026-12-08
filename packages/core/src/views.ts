import { callPhase, type CallAccount, type CallPhase } from "./accounts";
import { yesPrice, type MarketState } from "./quote";
import type { AssetSymbol } from "./constants";
import type { Direction } from "./fairPrice";

/** JSON-serialisable call summary for the feed, call page and API routes. */
export interface CallView {
  address: string;
  caller: string;
  market: string;
  marketId: string;
  asset: AssetSymbol | null;
  direction: Direction;
  target: number;
  headline: string;
  createdPrice: number;
  createdTs: number;
  endTs: number;
  initialPriceBps: number;
  phase: CallPhase;
  outcome: "pending" | "yes" | "no";
  resolvedPrice: number | null;
  /** Pyth publish time of the price that settled it (null unless settled by price). */
  resolvedPublishTime: number | null;
  adminResolved: boolean;
  /** Current YES probability while the market trades; null once closed. */
  yesPrice: number | null;
  thesisHash: string;
  /** B8: config.exact_only; only the keeper's exact first-price proof settles it. */
  exactOnly: boolean;
}

export function formatUsd(n: number): string {
  const digits = n >= 1000 ? 0 : 2;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function headline(asset: AssetSymbol | null, direction: Direction, target: number): string {
  return `${asset ?? "?"} ${direction} ${formatUsd(target)}`;
}

export function toCallView(
  address: string,
  call: CallAccount,
  market: MarketState | null,
  now: number,
  voidAfter: number,
  exactOnly = false,
): CallView {
  const phase = callPhase(call, now, voidAfter);
  const trading = phase === "live" && market && !market.resolved;
  return {
    address,
    caller: call.caller.toBase58(),
    market: call.pmMarket.toBase58(),
    marketId: call.marketId.toString(),
    asset: call.asset,
    direction: call.direction,
    target: call.target,
    headline: headline(call.asset, call.direction, call.target),
    createdPrice: call.createdPrice,
    createdTs: call.createdTs,
    endTs: call.endTs,
    initialPriceBps: call.initialPriceBps,
    phase,
    outcome: call.outcome,
    resolvedPrice: call.resolvedPrice,
    resolvedPublishTime: call.resolvedPublishTime,
    adminResolved: call.adminResolved,
    yesPrice: trading ? yesPrice(market, now) : null,
    thesisHash: call.thesisHash,
    exactOnly,
  };
}

const RANK: Record<CallPhase, number> = { live: 0, resolvable: 1, voidable: 2, resolved: 3, stale: 3 };

/** Live calls ending soonest first, then awaiting resolution, then finished (newest first). */
export function sortFeed<T extends Pick<CallView, "phase" | "endTs">>(calls: T[]): T[] {
  return [...calls].sort((a, b) => {
    const r = RANK[a.phase] - RANK[b.phase];
    if (r !== 0) return r;
    return RANK[a.phase] >= 3 ? b.endTs - a.endTs : a.endTs - b.endTs;
  });
}
