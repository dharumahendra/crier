import { NextResponse } from "next/server";
import { getThesis, listTakes } from "@/lib/server/social";
import { getKv } from "@/lib/server/kv";
import { voteCounts } from "@/lib/server/votes";

export const dynamic = "force-dynamic";

/** B4: the caller's thesis (verified against the on-chain hash) and the takes on one call, with Agree / Disagree counts. */
export async function GET(_req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  try {
    const [thesis, takes] = await Promise.all([getThesis(address), listTakes(address)]);
    const votes = await voteCounts(getKv(), address, takes.map((t) => t.id));
    return NextResponse.json(
      { thesis, takes: takes.map((t) => ({ ...t, agree: votes[t.id]?.agree ?? 0, disagree: votes[t.id]?.disagree ?? 0 })) },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}