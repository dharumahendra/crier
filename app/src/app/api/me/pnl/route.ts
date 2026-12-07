import { NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { costBasis } from "@crier/core";
import { getSnapshot } from "@/lib/server/chain";
import { walletFlows } from "@/lib/server/costIndex";

export const dynamic = "force-dynamic";

/** F3/A1: mUSDC paid and received per Crier market for one wallet (public on-chain data). */
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  try {
    new PublicKey(wallet);
  } catch {
    return NextResponse.json({ error: "Bad wallet." }, { status: 400 });
  }
  try {
    const snap = await getSnapshot();
    const flows = await walletFlows(wallet, { markets: new Set(snap.calls.map((c) => c.market)) });
    const basis = Object.fromEntries([...costBasis(flows)].map(([m, c]) => [m, c]));
    return NextResponse.json({ basis, trades: flows.length }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
