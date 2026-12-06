import { NextResponse, type NextRequest } from "next/server";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { withRpc } from "@/lib/server/chain";
import { serverKeypair } from "@/lib/server/keys";
import { clientIp, getStore } from "@/lib/server/limits";
import { checkDrip, DRIP } from "@/lib/server/drip";

export const dynamic = "force-dynamic";

/** POST { wallet } -> 0.01 devnet SOL for fees, rate limited. */
export async function POST(req: NextRequest) {
  const drip = serverKeypair("DRIP_SECRET_KEY");
  if (!drip) return NextResponse.json({ error: "Test SOL is not configured on this server." }, { status: 503 });

  let wallet: PublicKey;
  try {
    const body = await req.json();
    wallet = new PublicKey(String(body.wallet));
    // Real wallets are ed25519 keys: reject PDAs, program ids and the all-zero address.
    if (!PublicKey.isOnCurve(wallet.toBytes()) || wallet.equals(PublicKey.default)) throw new Error("not a wallet");
  } catch {
    return NextResponse.json({ error: "Send a valid wallet address." }, { status: 400 });
  }

  let walletLamports: number, dripLamports: number;
  try {
    const [info, dripBal] = await withRpc((c) =>
      Promise.all([c.getAccountInfo(wallet), c.getBalance(drip.publicKey)]),
    );
    // Only plain wallets: no program, token or data accounts.
    if (info && (info.executable || !info.owner.equals(SystemProgram.programId) || info.data.length > 0))
      return NextResponse.json({ error: "Send a valid wallet address." }, { status: 400 });
    walletLamports = info?.lamports ?? 0;
    dripLamports = dripBal;
  } catch {
    return NextResponse.json({ error: "Solana devnet is busy. Try again in a few seconds." }, { status: 503 });
  }
  const decision = await checkDrip({
    store: getStore(),
    wallet: wallet.toBase58(),
    ip: clientIp(req.headers),
    walletLamports,
    dripLamports,
  });
  if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status });

  try {
    const signature = await withRpc(async (c) => {
      const { blockhash, lastValidBlockHeight } = await c.getLatestBlockhash("confirmed");
      const tx = new Transaction({ feePayer: drip.publicKey, blockhash, lastValidBlockHeight }).add(
        SystemProgram.transfer({ fromPubkey: drip.publicKey, toPubkey: wallet, lamports: DRIP.lamports }),
      );
      tx.sign(drip);
      return c.sendRawTransaction(tx.serialize());
    });
    return NextResponse.json({ signature, sol: DRIP.lamports / 1e9 });
  } catch (e) {
    return NextResponse.json({ error: `Could not send test SOL: ${(e as Error).message}` }, { status: 502 });
  }
}
