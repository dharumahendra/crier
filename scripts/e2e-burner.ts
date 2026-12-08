/**
 * Funded burner for production E2E runs, so the suite does not lean on the
 * shared pm-AMM faucet (global daily cap) or Crier's per-IP drip limits.
 *
 *   CRIER_KEYPAIR=<dev keypair> [USDC_KEYPAIR=<drip keypair>] pnpm tsx e2e-burner.ts <out.json> [baseUrl]
 *   E2E_STORAGE_STATE=<out.json> pnpm exec playwright test ...   (in app/)
 *
 * Writes a Playwright storage state holding the burner in localStorage. The file
 * holds a devnet secret key: keep it outside the repo.
 */
import { writeFileSync } from "node:fs";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { utils } from "@anchor-lang/core";
import { MUSDC_DECIMALS, MUSDC_MINT } from "@crier/core";
import { explorerTx, loadKeypair, setup } from "./lib/env";

const SOL = 0.1;
const USDC = 600;

async function main() {
  const [out, base = "https://crier-sol.vercel.app"] = process.argv.slice(2);
  if (!out) throw new Error("Usage: e2e-burner.ts <out.json> [baseUrl]");
  const { connection, wallet } = setup();
  // mUSDC may come from another wallet (the drip stock); SOL and fees from CRIER_KEYPAIR.
  const usdcOwner = process.env.USDC_KEYPAIR ? loadKeypair(process.env.USDC_KEYPAIR) : wallet;
  const burner = Keypair.generate();
  const from = getAssociatedTokenAddressSync(MUSDC_MINT, usdcOwner.publicKey);
  const to = getAssociatedTokenAddressSync(MUSDC_MINT, burner.publicKey);
  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: wallet.publicKey, toPubkey: burner.publicKey, lamports: SOL * LAMPORTS_PER_SOL }),
    createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey, to, burner.publicKey, MUSDC_MINT),
    createTransferCheckedInstruction(from, MUSDC_MINT, to, usdcOwner.publicKey, BigInt(USDC * 10 ** MUSDC_DECIMALS), MUSDC_DECIMALS),
  );
  const sig = await sendAndConfirmTransaction(connection, tx, usdcOwner === wallet ? [wallet] : [wallet, usdcOwner], { commitment: "confirmed" });
  const state = {
    cookies: [],
    origins: [{ origin: new URL(base).origin, localStorage: [{ name: "crier-burner", value: utils.bytes.bs58.encode(burner.secretKey) }] }],
  };
  writeFileSync(out, JSON.stringify(state));
  console.log("burner", burner.publicKey.toBase58(), `${SOL} SOL + ${USDC} mUSDC`, explorerTx(sig));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
