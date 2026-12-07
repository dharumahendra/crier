import { NextResponse } from "next/server";
import { getKv } from "@/lib/server/kv";
import { checkSigned } from "@/lib/server/signed";
import { findCall } from "@/lib/server/social";
import { validateLadder } from "@/lib/ladder";

export const dynamic = "force-dynamic";

/** D3: the calls in the same ladder as ?call= (none: []). */
export async function GET(req: Request) {
  const call = new URL(req.url).searchParams.get("call") ?? "";
  const kv = getKv();
  const id = await kv.getStr(`ladderOf:${call}`);
  const calls: string[] = id ? JSON.parse((await kv.getStr(`ladder:${id}`)) ?? "[]") : [];
  return NextResponse.json({ calls }, { headers: { "cache-control": "no-store" } });
}

/** Signed "ladder" {calls}: link 2–4 calls the signer just made. */
export async function POST(req: Request) {
  const kv = getKv();
  const s = await checkSigned(kv, await req.json().catch(() => null), "ladder", { perHour: 10 });
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
  const list = (s.payload as { calls?: unknown })?.calls;
  if (!Array.isArray(list) || !list.every((x) => typeof x === "string")) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const views = await Promise.all((list as string[]).map((a) => findCall(a)));
  const v = validateLadder(views, s.wallet);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  for (const a of list as string[]) if (await kv.getStr(`ladderOf:${a}`)) return NextResponse.json({ error: "A call is already in a ladder." }, { status: 409 });
  const id = globalThis.crypto.randomUUID().slice(0, 12);
  await kv.setStr(`ladder:${id}`, JSON.stringify(list));
  for (const a of list as string[]) await kv.setStr(`ladderOf:${a}`, id);
  return NextResponse.json({ id });
}
