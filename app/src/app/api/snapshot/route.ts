import { NextResponse } from "next/server";
import { getSnapshot } from "@/lib/server/chain";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getSnapshot(), { headers: { "cache-control": "public, max-age=5" } });
  } catch (e) {
    return NextResponse.json({ error: `Could not read calls from devnet: ${(e as Error).message}` }, { status: 502 });
  }
}
