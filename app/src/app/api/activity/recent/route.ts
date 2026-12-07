import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getTape } from "@/lib/server/activity";

export const dynamic = "force-dynamic";

/** A2: newest trades on Crier calls for the tape. `?market=<pm-AMM market>` limits it to one call. */
export async function GET(req: Request) {
  const market = new URL(req.url).searchParams.get("market") ?? undefined;
  if (market) {
    try {
      new PublicKey(market);
    } catch {
      return NextResponse.json({ error: "Invalid market." }, { status: 400 });
    }
  }
  try {
    const tape = await getTape(market);
    return NextResponse.json(tape, { headers: { "cache-control": "public, max-age=10" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
