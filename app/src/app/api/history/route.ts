import { NextResponse, type NextRequest } from "next/server";
import { cached } from "@/lib/server/cache";

export const dynamic = "force-dynamic";

const PRODUCTS: Record<string, string> = { SOL: "SOL-USD", BTC: "BTC-USD" };

/**
 * Chart backdrop: Coinbase 1-minute closes (public API). Resolution never uses
 * this; it only uses the Pyth sponsor account on Solana. Pyth's history API
 * (benchmarks) is gone and Hermes needs a key, hence the reference feed.
 */
export async function GET(req: NextRequest) {
  const asset = req.nextUrl.searchParams.get("asset") ?? "SOL";
  const product = PRODUCTS[asset];
  if (!product) return NextResponse.json({ error: "Unknown asset" }, { status: 400 });
  try {
    const points = await cached(`history:${asset}`, 30_000, async () => {
      const r = await fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=60`, {
        headers: { "user-agent": "crier-devnet" },
        cache: "no-store",
      });
      if (!r.ok) throw new Error(`coinbase ${r.status}`);
      const rows = (await r.json()) as [number, number, number, number, number, number][];
      return rows.map(([t, , , , close]) => ({ time: t, value: close })).sort((a, b) => a.time - b.time);
    });
    return NextResponse.json({ source: "Coinbase 1-minute closes (reference)", points });
  } catch (e) {
    return NextResponse.json({ source: null, points: [], error: (e as Error).message });
  }
}
