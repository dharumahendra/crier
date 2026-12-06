import { NextResponse, type NextRequest } from "next/server";
import { cached } from "@/lib/server/cache";

export const dynamic = "force-dynamic";

interface PhoenixMarket {
  symbol: string;
  marketStatus: string;
  baseLotsDecimals: number;
  leverageTiers: { maxLeverage: number }[];
  statsSnapshot?: { openInterestBaseLots: string };
}

/** Phoenix perp context for a call's asset: open interest and max leverage (public API). */
export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol") ?? "";
  if (!/^[A-Z]{2,10}$/.test(symbol)) return NextResponse.json({ error: "bad symbol" }, { status: 400 });
  try {
    const markets = await cached("phoenix", 60_000, async () => {
      const r = await fetch("https://perp-api.phoenix.trade/exchange/markets", { cache: "no-store" });
      if (!r.ok) throw new Error(`phoenix ${r.status}`);
      return (await r.json()) as PhoenixMarket[];
    });
    const m = markets.find((x) => x.symbol === symbol);
    if (!m) return NextResponse.json({ error: "not listed" }, { status: 404 });
    const oi = Number(m.statsSnapshot?.openInterestBaseLots ?? 0) / 10 ** m.baseLotsDecimals;
    return NextResponse.json({
      symbol,
      status: m.marketStatus,
      openInterest: oi,
      maxLeverage: Math.max(...m.leverageTiers.map((t) => t.maxLeverage)),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
