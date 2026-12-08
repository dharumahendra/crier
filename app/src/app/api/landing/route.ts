import { NextResponse } from "next/server";
import { cached } from "@/lib/server/cache";
import { getSnapshot } from "@/lib/server/chain";
import { getStats } from "@/lib/server/activity";
import { getKv } from "@/lib/server/kv";
import { buildLanding, type LandingDto } from "@/lib/landing";

export const dynamic = "force-dynamic";

/**
 * Landing extras on top of the snapshot: mUSDC volume per call, thesis text of
 * the calls on the board, and each caller's newest trades and daily fees.
 * Everything comes from the same parsed pm-AMM trades as /api/stats.
 */
export async function GET() {
  try {
    const dto = await cached<LandingDto>("landing", 15_000, async () => {
      const [snap, stats] = await Promise.all([getSnapshot(), getStats().catch(() => null)]);
      const now = Math.floor(Date.now() / 1000);
      const onBoard = snap.calls.filter((c) => (c.phase !== "resolved" && c.phase !== "stale") || now - c.endTs < 7 * 86_400).slice(0, 80);
      const kv = getKv();
      const texts = await Promise.all(onBoard.map((c) => kv.getStr(`thesis:${c.address}`).catch(() => null)));
      const thesis: Record<string, string> = {};
      onBoard.forEach((c, i) => {
        if (texts[i]) thesis[c.address] = texts[i]!;
      });
      return buildLanding(stats?.ledger.rows ?? [], snap.calls, thesis, now);
    });
    return NextResponse.json(dto, { headers: { "cache-control": "public, max-age=15" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
