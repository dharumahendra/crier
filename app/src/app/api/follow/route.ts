import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getKv } from "@/lib/server/kv";
import { checkSigned } from "@/lib/server/signed";
import { FOLLOW_PER_HOUR, followerCount, following, setFollow } from "@/lib/server/follow";

export const dynamic = "force-dynamic";

const isKey = (s: unknown): s is string => {
  try {
    return typeof s === "string" && new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
};

/** B3: ?wallet= → callers it follows; ?caller= → follower count. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const kv = getKv();
  const wallet = q.get("wallet");
  const caller = q.get("caller");
  if (isKey(wallet)) return NextResponse.json({ following: await following(kv, wallet) }, { headers: { "cache-control": "no-store" } });
  if (isKey(caller)) return NextResponse.json({ followers: await followerCount(kv, caller) }, { headers: { "cache-control": "no-store" } });
  return NextResponse.json({ error: "Pass wallet or caller." }, { status: 400 });
}

/** Signed "follow" {caller, on}. */
export async function POST(req: Request) {
  const kv = getKv();
  const s = await checkSigned(kv, await req.json().catch(() => null), "follow", { perHour: FOLLOW_PER_HOUR });
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
  const p = s.payload as { caller?: unknown; on?: unknown };
  if (!isKey(p?.caller) || typeof p.on !== "boolean") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const r = await setFollow(kv, s.wallet, p.caller, p.on);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ following: await following(kv, s.wallet), followers: await followerCount(kv, p.caller) });
}
