import { NextResponse, type NextRequest } from "next/server";
import { Transaction } from "@solana/web3.js";
import { validateRelayTx } from "@crier/core";
import { serverConnection, withRpc } from "@/lib/server/chain";
import { invalidate } from "@/lib/server/cache";
import { serverKeypair } from "@/lib/server/keys";
import { clientIp, getStore } from "@/lib/server/limits";
import { checkRelay } from "@/lib/server/relayPolicy";

export const dynamic = "force-dynamic";

const NOT_CREATED = "Call not created. Nothing was charged.";

/** GET: the relayer public key (fee payer for create transactions). */
export async function GET() {
  const relayer = serverKeypair("RELAYER_SECRET_KEY");
  if (!relayer) return NextResponse.json({ error: "Relayer is not configured." }, { status: 503 });
  return NextResponse.json({ relayer: relayer.publicKey.toBase58() });
}

/** POST { tx: base64 } signed by the caller -> allowlist, limits, simulate, co-sign, send. */
export async function POST(req: NextRequest) {
  const relayer = serverKeypair("RELAYER_SECRET_KEY");
  if (!relayer) return NextResponse.json({ error: "Relayer is not configured." }, { status: 503 });

  let tx: Transaction;
  try {
    const body = await req.json();
    tx = Transaction.from(Buffer.from(String(body.tx), "base64"));
  } catch {
    return NextResponse.json({ error: "Send the signed transaction as base64." }, { status: 400 });
  }

  const check = validateRelayTx(tx, relayer.publicKey);
  if (!check.ok) {
    console.warn(JSON.stringify({ evt: "relay_reject", reason: check.error }));
    return NextResponse.json({ error: `${NOT_CREATED} ${check.error}` }, { status: 400 });
  }

  let relayerLamports: number;
  try {
    relayerLamports = await withRpc((c) => c.getBalance(relayer.publicKey));
  } catch {
    return NextResponse.json({ error: `${NOT_CREATED} Solana devnet is busy, try again.` }, { status: 503 });
  }
  const policy = await checkRelay({
    store: getStore(),
    caller: check.caller.toBase58(),
    ip: clientIp(req.headers),
    relayerLamports,
  });
  if (!policy.ok) return NextResponse.json({ error: `${NOT_CREATED} ${policy.error}` }, { status: policy.status });

  tx.partialSign(relayer);
  const sim = await withRpc((c) => c.simulateTransaction(tx)).catch((e) => ({ value: { err: String(e), logs: [] as string[] } }));
  if (sim.value.err) {
    const logs = sim.value.logs ?? [];
    const reason = logs.find((l) => /Error Message:|custom program error|insufficient/i.test(l)) ?? JSON.stringify(sim.value.err);
    console.warn(JSON.stringify({ evt: "relay_sim_fail", caller: check.caller.toBase58(), reason }));
    return NextResponse.json({ error: NOT_CREATED, detail: reason }, { status: 422 });
  }

  try {
    const signature = await serverConnection.sendRawTransaction(tx.serialize(), { skipPreflight: true, maxRetries: 5 });
    await policy.commit();
    invalidate("snapshot");
    console.info(JSON.stringify({ evt: "relay_sent", caller: check.caller.toBase58(), market: check.market.toBase58(), signature }));
    return NextResponse.json({ signature, market: check.market.toBase58() });
  } catch (e) {
    return NextResponse.json({ error: `${NOT_CREATED} ${(e as Error).message}` }, { status: 502 });
  }
}
