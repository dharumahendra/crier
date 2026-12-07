import type { Trade } from "@crier/core";

/**
 * Where a trade comes from, so traction can be audited honestly:
 *   builder      wallets run by the Crier team (house caller, tests), listed in BUILDER_WALLETS
 *   self         a caller trading their own call
 *   independent  everyone else
 */
export type Origin = "builder" | "self" | "independent";
export type WalletType = "burner" | "connected" | "copy" | "other";

export interface LedgerRow {
  signature: string;
  blockTime: number | null;
  call: string;
  headline: string;
  trader: string;
  label: string;
  usdc: number;
  origin: Origin;
  wallet: WalletType;
  /** Copy-vault trades: signed by the vault's trader PDA on behalf of this follower. */
  follower?: string;
}

export interface OriginTotals {
  trades: number;
  volumeUsdc: number;
  traders: number;
}

export interface Ledger {
  rows: LedgerRow[];
  byOrigin: Record<Origin, OriginTotals>;
}

const LABELS: Record<Trade["direction"], string> = {
  usdcToYes: "Back",
  usdcToNo: "Fade",
  yesToUsdc: "Sell YES",
  noToUsdc: "Sell NO",
  yesToNo: "Switch to NO",
  noToYes: "Switch to YES",
};

export const tradeLabel = (d: Trade["direction"]) => LABELS[d] ?? d;

export function buildLedger(
  trades: Trade[],
  calls: { market: string; address: string; caller: string; headline: string }[],
  opts: { builders: Set<string>; kinds: Map<string, "burner" | "connected">; copyTraders?: Map<string, string> },
): Ledger {
  const byMarket = new Map(calls.map((c) => [c.market, c]));
  const rows: LedgerRow[] = [];
  for (const tr of trades) {
    const c = byMarket.get(tr.market);
    if (!c) continue;
    const follower = opts.copyTraders?.get(tr.trader);
    const who = follower ?? tr.trader;
    const origin: Origin = opts.builders.has(who) ? "builder" : who === c.caller ? "self" : "independent";
    rows.push({
      signature: tr.signature,
      blockTime: tr.blockTime,
      call: c.address,
      headline: c.headline,
      trader: tr.trader,
      label: follower ? `Copy ${tradeLabel(tr.direction)}` : tradeLabel(tr.direction),
      usdc: tr.usdc,
      origin,
      wallet: follower ? "copy" : (opts.kinds.get(tr.trader) ?? "other"),
      ...(follower ? { follower } : {}),
    });
  }
  rows.sort((a, b) => (b.blockTime ?? 0) - (a.blockTime ?? 0) || a.signature.localeCompare(b.signature));

  const byOrigin = {} as Record<Origin, OriginTotals>;
  for (const o of ["builder", "self", "independent"] as Origin[]) {
    const mine = rows.filter((r) => r.origin === o);
    byOrigin[o] = {
      trades: mine.length,
      volumeUsdc: Math.round(mine.reduce((s, r) => s + r.usdc, 0) * 1e6) / 1e6,
      traders: new Set(mine.map((r) => r.trader)).size,
    };
  }
  return { rows, byOrigin };
}
