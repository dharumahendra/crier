import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { getKv } from "@/lib/server/kv";
import { checkSigned } from "@/lib/server/signed";

export const dynamic = "force-dynamic";

// Trim: values pasted into a dashboard or piped from a shell can carry a BOM, spaces or a newline.
const BOT = (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^\uFEFF/, "").trim().replace(/^@/, "");

/** A3: ?wallet= → whether alerts are available and whether this wallet is linked. */
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  let linked = false;
  try {
    new PublicKey(wallet);
    linked = !!(await getKv().getStr(`tg:wallet:${wallet}`));
  } catch {
    /* no wallet: just report availability */
  }
  return NextResponse.json({ enabled: !!BOT, linked, bot: BOT || null },{ headers: { "cache-control": "no-store" } });
}

/** Signed "tg-link" {}: a one-time code (10 min) the bot trades for this wallet on /start. */
export async function POST(req: Request) {
  if (!BOT) return NextResponse.json({ error: "Telegram alerts are not set up yet." }, { status: 503 });
  const kv = getKv();
  const s = await checkSigned(kv, await req.json().catch(() => null), "tg-link", { perHour: 10 });
  if (!s.ok) return NextResponse.json({ error: s.error }, { status: s.status });
  const code = Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(18))).toString("base64url");
  await kv.setStr(`tglink:${code}`, s.wallet, 600);
  return NextResponse.json({ url: `https://t.me/${BOT}?start=${code}` });
}
