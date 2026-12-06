import { NextResponse, type NextRequest } from "next/server";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { MUSDC_DECIMALS, MUSDC_MINT } from "@crier/core";
import { withRpc } from "@/lib/server/chain";
import { serverKeypair } from "@/lib/server/keys";
import { clientIp, getStore } from "@/lib/server/limits";
import { checkUsdcDrip, USDC_DRIP } from "@/lib/server/drip";

export const dynamic = "force-dynamic";

const tokenRaw = async (c: import("@solana/web3.js").Connection, ata: PublicKey) => {
  const info = await c.getTokenAccountBalance(ata).catch(() => null);
  return info ? Number(info.value.amount) : 0;
};

/**
 * POST { wallet } -> 100 test mUSDC from the drip wallet's stock. The app calls
 * this only after the shared pm-AMM faucet refused (daily cap, rate limit).
 */
export async function POST(req: NextRequest) {
  const drip = serverKeypair("DRIP_SECRET_KEY");
  if (!drip) return NextResponse.json({ error: "Test mUSDC is not configured on this server." }, { status: 503 });

  let wallet: PublicKey;
  try {
    const body = await req.json();
    wallet = new PublicKey(String(body.wallet));
    if (!PublicKey.isOnCurve(wallet.toBytes()) || wallet.equals(PublicKey.default)) throw new Error("not a wallet");
  } catch {
    return NextResponse.json({ error: "Send a valid wallet address." }, { status: 400 });
  }

  const from = getAssociatedTokenAddressSync(MUSDC_MINT, drip.publicKey);
  const to = getAssociatedTokenAddressSync(MUSDC_MINT, wallet);
  let walletUsdcRaw: number, stockRaw: number;
  try {
    const [info, w, s] = await withRpc((c) => Promise.all([c.getAccountInfo(wallet), tokenRaw(c, to), tokenRaw(c, from)]));
    if (info && (info.executable || !info.owner.equals(SystemProgram.programId) || info.data.length > 0))
      return NextResponse.json({ error: "Send a valid wallet address." }, { status: 400 });
    walletUsdcRaw = w;
    stockRaw = s;
  } catch {
    return NextResponse.json({ error: "Solana devnet is busy. Try again in a few seconds." }, { status: 503 });
  }

  const decision = await checkUsdcDrip({ store: getStore(), wallet: wallet.toBase58(), ip: clientIp(req.headers), walletUsdcRaw, stockRaw });
  if (!decision.ok) {
    console.warn(JSON.stringify({ evt: "usdc_drip_refused", reason: decision.error, stock: stockRaw }));
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  }

  try {
    const signature = await withRpc(async (c) => {
      const { blockhash, lastValidBlockHeight } = await c.getLatestBlockhash("confirmed");
      const tx = new Transaction({ feePayer: drip.publicKey, blockhash, lastValidBlockHeight }).add(
        createAssociatedTokenAccountIdempotentInstruction(drip.publicKey, to, wallet, MUSDC_MINT),
        createTransferCheckedInstruction(from, MUSDC_MINT, to, drip.publicKey, USDC_DRIP.amountRaw, MUSDC_DECIMALS),
      );
      tx.sign(drip);
      return c.sendRawTransaction(tx.serialize());
    });
    console.info(JSON.stringify({ evt: "usdc_drip_sent", stock: stockRaw - USDC_DRIP.amountRaw }));
    return NextResponse.json({ signature, usdc: USDC_DRIP.amountRaw / 10 ** MUSDC_DECIMALS });
  } catch (e) {
    return NextResponse.json({ error: `Could not send test mUSDC: ${(e as Error).message}` }, { status: 502 });
  }
}
