import { NextResponse, type NextRequest } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { markWallet } from "@/lib/server/activity";
import { clientIp, getStore } from "@/lib/server/limits";

export const dynamic = "force-dynamic";

/** POST { wallet, kind }: lets /stats split burner and connected traders. */
export async function POST(req: NextRequest) {
  try {
    const { wallet, kind } = await req.json();
    new PublicKey(String(wallet));
    if (kind !== "burner" && kind !== "connected") throw new Error("kind");
    const n = await getStore().incr(`wkind:ip:${clientIp(req.headers)}`, 3600);
    if (n > 60) return NextResponse.json({ ok: false }, { status: 429 });
    await markWallet(String(wallet), kind);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
