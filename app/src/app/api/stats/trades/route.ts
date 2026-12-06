import { NextResponse } from "next/server";
import { BUILDER_WALLETS, getStats } from "@/lib/server/activity";
import { CRIER_PROGRAM_ID, PM_AMM_PROGRAM_ID } from "@crier/core";

export const dynamic = "force-dynamic";

/** Every pm-AMM trade on a Crier call, for anyone to audit against the chain. */
export async function GET() {
  try {
    const s = await getStats();
    return NextResponse.json(
      {
        cluster: "devnet",
        updatedAt: s.updatedAt,
        partial: s.partial,
        method:
          "Trades are successful pm-AMM swap instructions on markets created by Crier calls; usdc is the trader's mUSDC change. " +
          "origin: builder = wallets run by the Crier team (listed below), self = the caller trading their own call, independent = everyone else. " +
          "wallet: how the wallet was tagged by the Crier app (burner = in-browser test wallet, connected = Solflare/Phantom/Backpack, other = untagged).",
        programs: { crier: CRIER_PROGRAM_ID.toBase58(), pmAmm: PM_AMM_PROGRAM_ID.toBase58() },
        builderWallets: [...BUILDER_WALLETS],
        totals: s.ledger.byOrigin,
        trades: s.ledger.rows,
      },
      { headers: { "cache-control": "public, max-age=60" } },
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
