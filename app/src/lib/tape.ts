import type { CallView, SwapDirectionName, Trade } from "@crier/core";

/** Below this many trades in the last day the tape stays hidden (an empty tape reads worse than none). */
export const MIN_TAPE_TRADES = 3;

export interface TapeItem {
  signature: string;
  call: string;
  headline: string;
  trader: string;
  side: "back" | "fade";
  verb: string;
  usdc: number;
  blockTime: number;
  /** Wallet run by the Crier team (house caller, test runs). */
  team: boolean;
}

const LABEL: Record<SwapDirectionName, [TapeItem["side"], string]> = {
  usdcToYes: ["back", "backed"],
  usdcToNo: ["fade", "faded"],
  yesToUsdc: ["back", "sold back"],
  noToUsdc: ["fade", "sold fade"],
  yesToNo: ["fade", "flipped to fade"],
  noToYes: ["back", "flipped to back"],
};

/** Trades on Crier markets as tape rows, newest first. */
export function buildTape(trades: Trade[], calls: CallView[], team: Set<string>, limit = 20): TapeItem[] {
  const byMarket = new Map(calls.map((c) => [c.market, c]));
  const out: TapeItem[] = [];
  for (const t of trades) {
    const call = byMarket.get(t.market);
    if (!call || t.blockTime === null) continue;
    const [side, verb] = LABEL[t.direction];
    out.push({
      signature: t.signature,
      call: call.address,
      headline: call.headline,
      trader: t.trader,
      side,
      verb,
      usdc: t.usdc,
      blockTime: t.blockTime,
      team: team.has(t.trader),
    });
  }
  return out.sort((a, b) => b.blockTime - a.blockTime).slice(0, limit);
}

/** "12s", "2m", "3h", "2d". */
export function tapeAge(blockTime: number, now: number): string {
  const s = now - blockTime;
  if (s < 1) return "now";
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86_400)}d`;
}
