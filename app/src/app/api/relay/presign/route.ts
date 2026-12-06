import { NextResponse, type NextRequest } from "next/server";
import { Transaction } from "@solana/web3.js";
import { validateRelayTx } from "@crier/core";
import { withRpc } from "@/lib/server/chain";
import { serverKeypair } from "@/lib/server/keys";
import { clientIp, getStore } from "@/lib/server/limits";
import { checkRelay } from "@/lib/server/relayPolicy";

export const dynamic = "force-dynamic";

const NOT_CREATED = "Call not created. Nothing was charged.";

/**
 * POST { tx: base64 } NOT yet signed by the caller -> allowlist + limits -> relayer
 * signs first. Wallets such as Solflare rewrite unsigned transactions (they add a
 * priority fee); a transaction that already carries another signature is left as is.
 * Nothing is sent here: POST /api/relay checks the caller's signature, simulates
 * and sends. Limits are only consumed on send.
 */
export async function POST(req: NextRequest) {
  const relayer = serverKeypair("RELAYER_SECRET_KEY");
  if (!relayer) return NextResponse.json({ error: "Relayer is not configured." }, { status: 503 });

  let tx: Transaction;
  try {
    const body = await req.json();
    tx = Transaction.from(Buffer.from(String(body.tx), "base64"));
  } catch {
    return NextResponse.json({ error: "Send the transaction as base64." }, { status: 400 });
  }

  const check = validateRelayTx(tx, relayer.publicKey, { callerSigned: false });
  if (!check.ok) {
    console.warn(JSON.stringify({ evt: "presign_reject", reason: check.error }));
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
  return NextResponse.json({
    tx: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"),
  });
}
