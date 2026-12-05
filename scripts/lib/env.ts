import { readFileSync } from "node:fs";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Program, Wallet } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { crierIdl, type Crier, DEFAULT_RPC_URL, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "@crier/core";

/** Loads a Solana CLI keypair file. The path comes from env, never from the repo. */
export function loadKeypair(path: string): Keypair {
  const raw = JSON.parse(readFileSync(path, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

export interface Ctx {
  connection: Connection;
  wallet: Keypair;
  provider: AnchorProvider;
  program: Program<Crier>;
  pm: PmAmmClient;
}

export function setup(): Ctx {
  const rpc = process.env.RPC_URL ?? DEFAULT_RPC_URL;
  if (/mainnet/i.test(rpc)) throw new Error("Refusing to run against mainnet. Crier is devnet only.");
  const keypairPath = process.env.CRIER_KEYPAIR;
  if (!keypairPath) {
    throw new Error("Set CRIER_KEYPAIR to the dev wallet keypair path (kept outside the repo).");
  }
  const wallet = loadKeypair(keypairPath);
  const connection = new Connection(rpc, "confirmed");
  const provider = new AnchorProvider(connection, new Wallet(wallet), { commitment: "confirmed" });
  const program = new Program<Crier>(crierIdl as Crier, provider);
  const pm = PmAmmClient.fromProvider(provider, PM_AMM_PROGRAM_ID, MUSDC_MINT);
  return { connection, wallet, provider, program, pm };
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddr = (a: PublicKey | string) =>
  `https://explorer.solana.com/address/${a.toString()}?cluster=devnet`;

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
