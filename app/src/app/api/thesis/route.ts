import { NextResponse } from "next/server";
import { cleanText } from "@/lib/takes";
import { findCall, saveThesis } from "@/lib/server/social";

export const dynamic = "force-dynamic";

/**
 * B4: store a call's thesis text. No signature needed: the text is accepted only
 * when its SHA-256 equals the thesis_hash the caller signed into create_call.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const call = typeof body?.call === "string" ? await findCall(body.call) : null;
  if (!call) return NextResponse.json({ error: "Call not found yet. Try again in a few seconds." }, { status: 404 });
  const c = cleanText(body.text);
  if (!c.ok || c.text !== body.text) return NextResponse.json({ error: c.ok ? "Text changed while cleaning." : c.error }, { status: 400 });
  if (!(await saveThesis(call, c.text))) return NextResponse.json({ error: "This text does not match the call's on-chain hash." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
