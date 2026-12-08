import { NextResponse } from "next/server";
import { cleanText } from "@/lib/takes";
import { getKv } from "@/lib/server/kv";
import { checkSigned } from "@/lib/server/signed";
import { addTake, ADMIN_WALLETS, findCall, findTake, hideTake, writerSide } from "@/lib/server/social";
import { countReport } from "@/lib/server/reports";
import { castVote } from "@/lib/server/votes";

export const dynamic = "force-dynamic";

/** B4: post a take (signed "take" {call, text}), 5 per hour per wallet. */
export async function POST(req: Request) {
  if (process.env.REPLIES_ENABLED === "0") return NextResponse.json({ error: "Takes are paused." }, { status: 503 });
  const body = await req.json().catch(() => null);
  const s = await checkSigned(getKv(), body, "take", { perHour: 5 });
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
  const p = s.payload as { call?: string; text?: string };
  const call = typeof p?.call === "string" ? await findCall(p.call) : null;
  if (!call) return NextResponse.json({ error: "Call not found." }, { status: 404 });
  const c = cleanText(p.text ?? "");
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  return NextResponse.json({ take: await addTake(call, s.wallet, c.text) });
}

/**
 * Signed "report-take" {call, id} from a wallet holding YES or NO in that call
 * (hides after 3 such wallets), or signed "hide-take" from a moderator wallet.
 */
export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const kv = getKv();
  if (body?.action === "vote-take") {
    // Agree / Disagree: any signed wallet, once per take (stored by Crier, not on-chain).
    const s = await checkSigned(kv, body, "vote-take", { perHour: 60 });
    if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
    const p = s.payload as { call?: unknown; id?: unknown; vote?: unknown };
    if (typeof p?.call !== "string" || typeof p?.id !== "string" || (p.vote !== "agree" && p.vote !== "disagree"))
      return NextResponse.json({ error: "Bad request." }, { status: 400 });
    const take = await findTake(p.call, p.id);
    if (!take) return NextResponse.json({ error: "Take not found." }, { status: 404 });
    const vote = await castVote(kv, { call: p.call, id: p.id, wallet: s.wallet, author: take.wallet, vote: p.vote });
    if (vote === "own") return NextResponse.json({ error: "You can't vote on your own take." }, { status: 400 });
    return NextResponse.json({ ok: true, vote });
  }
  if (body?.action === "hide-take") {
    const s = await checkSigned(kv, body, "hide-take");
    if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
    if (!ADMIN_WALLETS.has(s.wallet)) return NextResponse.json({ error: "Moderators only." }, { status: 403 });
    const p = s.payload as { call: string; id: string };
    await hideTake(p.call, p.id);
    return NextResponse.json({ ok: true });
  }
  const s = await checkSigned(kv, body, "report-take", { perHour: 20 });
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
  const p = s.payload as { call?: unknown; id?: unknown };
  if (typeof p?.call !== "string" || typeof p?.id !== "string") return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const [call, take] = await Promise.all([findCall(p.call), findTake(p.call, p.id)]);
  if (!call || !take) return NextResponse.json({ error: "Take not found." }, { status: 404 });
  const { side } = await writerSide(call, s.wallet).catch(() => ({ side: "none" as const }));
  if (side === "none") return NextResponse.json({ error: "Only traders on this call can report its takes." }, { status: 403 });
  const result = await countReport(kv, { call: p.call, id: p.id, reporter: s.wallet, author: take.wallet });
  return NextResponse.json({ ok: true, result });
}
