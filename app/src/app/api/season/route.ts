import { NextResponse } from "next/server";
import { getFrozenSeason, getSeason } from "@/lib/server/season";

export const dynamic = "force-dynamic";

/** D1: current season standings, or ?id=YYYY-MM-DD for a frozen past season (used by the payout script). */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  try {
    if (id) {
      const s = await getFrozenSeason(id);
      return s ? NextResponse.json(s) : NextResponse.json({ error: "No frozen season with that id." }, { status: 404 });
    }
    return NextResponse.json(await getSeason(), { headers: { "cache-control": "public, s-maxage=60" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
