import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, type AccountInfo, type Connection } from "@solana/web3.js";
import type { Clients } from "./builders";
import { MUSDC_DECIMALS } from "./constants";
import { tokenAmount } from "./trade";
import type { CallView } from "./views";

export interface Balance {
  yesRaw: bigint;
  noRaw: bigint;
}

export type PositionStatus = "live" | "settling" | "won" | "lost" | "stale";

export interface PortfolioPosition {
  call: string;
  market: string;
  headline: string;
  caller: string;
  endTs: number;
  status: PositionStatus;
  yes: number;
  no: number;
  yesRaw: bigint;
  noRaw: bigint;
  /** Mark value in mUSDC (live: at current odds, before the sell fee); null while settling or stale. */
  valueUsdc: number | null;
  claimableUsdc: number;
}

const human = (raw: bigint) => Number(raw) / 10 ** MUSDC_DECIMALS;
const RANK: Record<PositionStatus, number> = { won: 0, live: 1, settling: 2, stale: 3, lost: 3 };

/** A1: a wallet's positions across calls, from its YES/NO balances per market. */
export function positionsFor(calls: CallView[], balances: Map<string, Balance>): PortfolioPosition[] {
  const out: PortfolioPosition[] = [];
  for (const c of calls) {
    const b = balances.get(c.market);
    if (!b || (b.yesRaw === 0n && b.noRaw === 0n)) continue;
    const yes = human(b.yesRaw);
    const no = human(b.noRaw);
    let status: PositionStatus;
    let valueUsdc: number | null = null;
    let claimableUsdc = 0;
    if (c.phase === "resolved" && c.outcome !== "pending") {
      const win = c.outcome === "yes" ? yes : no;
      status = win > 0 ? "won" : "lost";
      valueUsdc = win;
      claimableUsdc = win;
    } else if (c.phase === "live" && c.yesPrice !== null) {
      status = "live";
      valueUsdc = yes * c.yesPrice + no * (1 - c.yesPrice);
    } else if (c.phase === "stale" || c.phase === "voidable") {
      status = "stale";
    } else {
      status = "settling";
    }
    out.push({ call: c.address, market: c.market, headline: c.headline, caller: c.caller, endTs: c.endTs, status, yes, no, yesRaw: b.yesRaw, noRaw: b.noRaw, valueUsdc, claimableUsdc });
  }
  return out.sort((a, b) => {
    const r = RANK[a.status] - RANK[b.status];
    if (r !== 0) return r;
    return a.status === "live" || a.status === "settling" ? a.endTs - b.endTs : b.endTs - a.endTs;
  });
}

export function portfolioTotals(ps: PortfolioPosition[]) {
  return {
    valueUsdc: ps.reduce((s, p) => s + (p.valueUsdc ?? 0), 0),
    claimableUsdc: ps.reduce((s, p) => s + p.claimableUsdc, 0),
    open: ps.filter((p) => p.status === "live" || p.status === "settling").length,
    claimable: ps.filter((p) => p.claimableUsdc > 0).length,
  };
}

/** YES/NO balances of `owner` in every given market: derived ATAs, read 100 at a time. */
export async function fetchBalances(connection: Connection, clients: Pick<Clients, "pm">, owner: PublicKey, markets: string[]): Promise<Map<string, Balance>> {
  const keys = markets.flatMap((m) => {
    const market = new PublicKey(m);
    return [clients.pm.yesMint(market), clients.pm.noMint(market)].map((mint) => getAssociatedTokenAddressSync(mint, owner));
  });
  const infos: (AccountInfo<Buffer> | null)[] = [];
  for (let i = 0; i < keys.length; i += 100) infos.push(...(await connection.getMultipleAccountsInfo(keys.slice(i, i + 100))));
  const out = new Map<string, Balance>();
  markets.forEach((m, i) => out.set(m, { yesRaw: tokenAmount(infos[2 * i]?.data) ?? 0n, noRaw: tokenAmount(infos[2 * i + 1]?.data) ?? 0n }));
  return out;
}
