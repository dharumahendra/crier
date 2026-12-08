import { BorshAccountsCoder, type Idl } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import crierIdlJson from "./idl/crier.json";
import { FEEDS, type AssetSymbol } from "./constants";
import type { Direction } from "./fairPrice";

const coder = new BorshAccountsCoder(crierIdlJson as unknown as Idl);

type BNLike = { toString(): string };
const big = (v: BNLike) => BigInt(v.toString());
const num = (v: BNLike) => Number(v.toString());
const variant = <T extends string>(e: Record<string, unknown>) => Object.keys(e)[0].toLowerCase() as T;
const hex = (b: number[] | Uint8Array) => Buffer.from(b).toString("hex");
const scaled = (v: bigint, expo: number) => Number(v) * 10 ** expo;

export type CallStatus = "open" | "resolved" | "stale";
export type Outcome = "pending" | "yes" | "no";

export interface CallAccount {
  caller: PublicKey;
  pmMarket: PublicKey;
  marketId: bigint;
  feedId: string;
  /** Asset for a known feed id, else null (feed removed from the allowlist). */
  asset: AssetSymbol | null;
  direction: Direction;
  targetPrice: bigint;
  targetExpo: number;
  /** Target in USD. */
  target: number;
  createdPrice: number;
  createdPublishTime: number;
  createdTs: number;
  endTs: number;
  initialPriceBps: number;
  status: CallStatus;
  outcome: Outcome;
  /** Resolution price in USD, null until resolved by price. */
  resolvedPrice: number | null;
  resolvedPublishTime: number | null;
  adminResolved: boolean;
  thesisHash: string;
}

export interface CallerProfileAccount {
  caller: PublicKey;
  callsTotal: number;
  callsWon: number;
  callsLost: number;
  callsAdminResolved: number;
  openCalls: number;
  feesWithdrawn: bigint;
  createdTs: number;
  /** won / (won + lost), null with no decided calls. */
  winRate: number | null;
}

export interface FeedEntryAccount {
  feedId: string;
  symbol: string;
  priceAccount: PublicKey;
  sigmaBps: number;
  maxPublishDelay: number;
}

export interface ConfigAccount {
  admin: PublicKey;
  treasury: PublicKey;
  collateralMint: PublicKey;
  feeSplitBps: number;
  maxCreateAge: number;
  voidAfter: number;
  maxOpenCalls: number;
  feeds: FeedEntryAccount[];
  /** B3: the wallet allowed (with each vault's follower) to run copy_execute. */
  keeper: PublicKey;
  /** B8: only resolve_call_exact settles calls (the sponsor-feed path is closed). */
  exactOnly: boolean;
}

export function assetForFeedId(feedId: string): AssetSymbol | null {
  const f = Object.values(FEEDS).find((x) => x.feedId === feedId);
  return f ? f.symbol : null;
}

export function decodeCall(data: Buffer | Uint8Array): CallAccount {
  const a = coder.decode("Call", Buffer.from(data));
  const status = variant<CallStatus>(a.status);
  const outcome = variant<Outcome>(a.outcome);
  const feedId = hex(a.feed_id);
  const resolvedPublishTime = num(a.resolved_publish_time);
  const byPrice = status === "resolved" && !a.admin_resolved && resolvedPublishTime > 0;
  return {
    caller: a.caller,
    pmMarket: a.pm_market,
    marketId: big(a.market_id),
    feedId,
    asset: assetForFeedId(feedId),
    direction: variant<Direction>(a.direction),
    targetPrice: big(a.target_price),
    targetExpo: a.target_expo,
    target: scaled(big(a.target_price), a.target_expo),
    createdPrice: scaled(big(a.created_price), a.created_expo),
    createdPublishTime: num(a.created_publish_time),
    createdTs: num(a.created_ts),
    endTs: num(a.end_ts),
    initialPriceBps: a.initial_price_bps,
    status,
    outcome,
    resolvedPrice: byPrice ? scaled(big(a.resolved_price), a.resolved_expo) : null,
    resolvedPublishTime: byPrice ? resolvedPublishTime : null,
    adminResolved: a.admin_resolved,
    thesisHash: hex(a.thesis_hash),
  };
}

export function decodeCallerProfile(data: Buffer | Uint8Array): CallerProfileAccount {
  const a = coder.decode("CallerProfile", Buffer.from(data));
  const decided = a.calls_won + a.calls_lost;
  return {
    caller: a.caller,
    callsTotal: a.calls_total,
    callsWon: a.calls_won,
    callsLost: a.calls_lost,
    callsAdminResolved: a.calls_admin_resolved,
    openCalls: a.open_calls,
    feesWithdrawn: big(a.fees_withdrawn),
    createdTs: num(a.created_ts),
    winRate: decided === 0 ? null : a.calls_won / decided,
  };
}

export function decodeConfig(data: Buffer | Uint8Array): ConfigAccount {
  const a = coder.decode("Config", Buffer.from(data));
  return {
    admin: a.admin,
    treasury: a.treasury,
    collateralMint: a.collateral_mint,
    feeSplitBps: a.fee_split_bps,
    maxCreateAge: num(a.max_create_age),
    voidAfter: num(a.void_after),
    maxOpenCalls: a.max_open_calls,
    feeds: a.feeds.map((f: any) => ({
      feedId: hex(f.feed_id),
      symbol: Buffer.from(f.symbol).toString("utf8").replace(/\0+$/, ""),
      priceAccount: f.price_account,
      sigmaBps: f.sigma_bps,
      maxPublishDelay: num(f.max_publish_delay),
    })),
    keeper: a.keeper,
    exactOnly: Boolean(a.exact_only),
  };
}

/** Account discriminators, for getProgramAccounts memcmp filters. */
export const ACCOUNT_DISCRIMINATOR = {
  call: coder.accountDiscriminator("Call"),
  callerProfile: coder.accountDiscriminator("CallerProfile"),
  config: coder.accountDiscriminator("Config"),
};

/**
 * UI lifecycle of a call:
 * live (trading) -> resolvable (end_ts passed, anyone can resolve)
 * -> resolved; or voidable (void window passed, mark_stale) -> stale.
 */
export type CallPhase = "live" | "resolvable" | "voidable" | "resolved" | "stale";

export function callPhase(call: Pick<CallAccount, "status" | "endTs">, now: number, voidAfter: number): CallPhase {
  if (call.status === "resolved") return "resolved";
  if (call.status === "stale") return "stale";
  if (now < call.endTs) return "live";
  if (now >= call.endTs + voidAfter) return "voidable";
  return "resolvable";
}
