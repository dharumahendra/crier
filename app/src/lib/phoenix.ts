/** Phoenix perps (mainnet) public API shapes and the summary Crier shows next to a call. */
export const PHOENIX_API = "https://perp-api.phoenix.trade";

export interface PhoenixMarket {
  symbol: string;
  marketStatus: string;
  baseLotsDecimals: number;
  leverageTiers: { maxLeverage: number }[];
  statsSnapshot?: { openInterestBaseLots: string };
}

export interface PhoenixPrices {
  slot: number;
  markets: { symbol: string; best_bid: number; best_ask: number; mid: number; mark_price: number; last_update_slot: number }[];
}

export interface PhoenixSummary {
  symbol: string;
  status: string;
  /** Base units, e.g. SOL. */
  openInterest: number;
  maxLeverage: number;
  markPrice: number | null;
  mid: number | null;
}

export function phoenixSummary(markets: PhoenixMarket[], prices: PhoenixPrices | null, symbol: string): PhoenixSummary | null {
  const m = markets.find((x) => x.symbol === symbol);
  if (!m) return null;
  const p = prices?.markets.find((x) => x.symbol === symbol);
  return {
    symbol,
    status: m.marketStatus,
    openInterest: Number(m.statsSnapshot?.openInterestBaseLots ?? 0) / 10 ** m.baseLotsDecimals,
    maxLeverage: Math.max(...m.leverageTiers.map((t) => t.maxLeverage)),
    markPrice: p && Number.isFinite(p.mark_price) ? p.mark_price : null,
    mid: p && Number.isFinite(p.mid) ? p.mid : null,
  };
}
