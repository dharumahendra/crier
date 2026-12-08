import { NextResponse, type NextRequest } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { markWallet } from "@/lib/server/activity";
import { getKv } from "@/lib/server/kv";
import { overIpLimit } from "@/lib/server/limits";
import { checkSigned } from "@/lib/server/signed";

export const dynamic = "force-dynamic";

/**
 * Lets /stats split burner and connected traders.
 * - burner: a signed "wallet-kind" action (the instant wallet signs silently), so
 *   nobody can tag someone else's wallet as a burner. A burner tag outranks a
 *   connected tag in /stats.
 * - connected: { wallet, kind } unsigned (asking a real wallet for a signature
 *   just for a stats label would cost a popup); refused for off-curve addresses
 *   (PDAs such as copy traders) and capped per IP.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (await overIpLimit(req.headers, "wkind", 30).catch(() => false)) return NextResponse.json({ ok: false }, { status: 429 });
  if (body?.action === "wallet-kind") {
    const s = await checkSigned(getKv(), body, "wallet-kind", { perHour: 10 });
    if (!s.ok) return NextResponse.json({ ok: false, error: s.error }, { status: s.status });
    if ((s.payload as { kind?: unknown })?.kind !== "burner") return NextResponse.json({ ok: false }, { status: 400 });
    await markWallet(s.wallet, "burner");
    return NextResponse.json({ ok: true });
  }
  try {
    if (body?.kind !== "connected") throw new Error("kind");
    const key = new PublicKey(String(body.wallet));
    if (!PublicKey.isOnCurve(key.toBytes())) throw new Error("pda");
    await markWallet(key.toBase58(), "connected");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
