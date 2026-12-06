import { NextResponse } from "next/server";
import { getStats } from "@/lib/server/activity";

export const dynamic = "force-dynamic";

/** Headline traction numbers (no per-trade rows; those are at /api/stats/trades). */
export async function GET() {
  try {
    const { ledger, ...totals } = await getStats();
    return NextResponse.json(
      { ...totals, byOrigin: ledger.byOrigin },
      { headers: { "cache-control": "public, max-age=30, stale-while-revalidate=60" } },
    );
  } catch {
    return NextResponse.json({ error: "Could not read devnet right now." }, { status: 503 });
  }
}
