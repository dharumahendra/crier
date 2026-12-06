import type { VersionedTransactionResponse } from "@solana/web3.js";
import pmIdlJson from "./idl/pm_amm.json";
import { MUSDC_MINT, PM_AMM_PROGRAM_ID } from "./constants";

const SWAP_DISC = Buffer.from((pmIdlJson as { instructions: { name: string; discriminator: number[] }[] }).instructions.find((i) => i.name === "swap")!.discriminator);
const DIRECTIONS = ["usdcToYes", "usdcToNo", "yesToUsdc", "noToUsdc", "yesToNo", "noToYes"] as const;
export type SwapDirectionName = (typeof DIRECTIONS)[number];

export interface Trade {
  signature: string;
  slot: number;
  blockTime: number | null;
  market: string;
  trader: string;
  direction: SwapDirectionName;
  /** mUSDC moved for the trader (abs, human units); 0 for YES<->NO. */
  usdc: number;
}

/**
 * pm-AMM swaps in a confirmed transaction (top-level instructions), with the
 * trader's mUSDC change from token balances. Failed transactions yield none.
 */
export function parseTrades(signature: string, tx: VersionedTransactionResponse | null): Trade[] {
  if (!tx || tx.meta?.err) return [];
  const msg = tx.transaction.message;
  const keys = msg.getAccountKeys({ accountKeysFromLookups: tx.meta?.loadedAddresses }).keySegments().flat();
  const out: Trade[] = [];
  for (const ix of msg.compiledInstructions) {
    if (!keys[ix.programIdIndex]?.equals(PM_AMM_PROGRAM_ID)) continue;
    const data = Buffer.from(ix.data);
    if (data.length < 9 || !data.subarray(0, 8).equals(SWAP_DISC)) continue;
    const direction = DIRECTIONS[data[8]];
    if (!direction) continue;
    const trader = keys[ix.accountKeyIndexes[0]];
    const market = keys[ix.accountKeyIndexes[1]];
    type Balances = NonNullable<VersionedTransactionResponse["meta"]>["preTokenBalances"];
    const bal = (list: Balances) =>
      Number(list?.find((b) => b.owner === trader.toBase58() && b.mint === MUSDC_MINT.toBase58())?.uiTokenAmount.uiAmount ?? 0);
    const usdc = Math.abs(bal(tx.meta?.postTokenBalances) - bal(tx.meta?.preTokenBalances));
    out.push({ signature, slot: tx.slot, blockTime: tx.blockTime ?? null, market: market.toBase58(), trader: trader.toBase58(), direction, usdc });
  }
  return out;
}

export interface ActivityTotals {
  trades: number;
  volumeUsdc: number;
  traders: string[];
}

export function totals(trades: Trade[]): ActivityTotals {
  return {
    trades: trades.length,
    volumeUsdc: trades.reduce((s, t) => s + t.usdc, 0),
    traders: [...new Set(trades.map((t) => t.trader))],
  };
}

