import { NextResponse, type NextRequest } from "next/server";
import { cached } from "@/lib/server/cache";
import { PHOENIX_API, phoenixSummary, type PhoenixMarket, type PhoenixPrices } from "@/lib/phoenix";

export const dynamic = "force-dynamic";

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(`${PHOENIX_API}${path}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`phoenix ${path} ${r.status}`);
  return (await r.json()) as T;
}

/** Phoenix perp context for a call's asset: mark price, open interest, max leverage (public mainnet API). */
export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol") ?? "";
  if (!/^[A-Z]{2,10}$/.test(symbol)) return NextResponse.json({ error: "bad symbol" }, { status: 400 });
  try {
    const [markets, prices] = await Promise.all([
      cached("phoenix-markets", 60_000, () => getJson<PhoenixMarket[]>("/exchange/markets")),
      cached("phoenix-prices", 10_000, () => getJson<PhoenixPrices>("/exchange/prices")).catch(() => null),
    ]);
    const s = phoenixSummary(markets, prices, symbol);
    if (!s) return NextResponse.json({ error: "not listed" }, { status: 404 });
    return NextResponse.json(s, { headers: { "cache-control": "public, max-age=10" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
