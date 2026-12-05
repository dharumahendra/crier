import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CRIER_PROGRAM_ID, MUSDC_MINT, SEEDS } from "./constants";

const enc = (s: string) => Buffer.from(s, "utf8");

export function configPda(programId = CRIER_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync([enc(SEEDS.config)], programId)[0];
}

/** Data-less, System-owned PDA that is `market.authority` for all of a caller's markets. */
export function callerAuthorityPda(caller: PublicKey, programId = CRIER_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync([enc(SEEDS.authority), caller.toBuffer()], programId)[0];
}

export function callerProfilePda(caller: PublicKey, programId = CRIER_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync([enc(SEEDS.profile), caller.toBuffer()], programId)[0];
}

export function callPda(pmMarket: PublicKey, programId = CRIER_PROGRAM_ID): PublicKey {
  return PublicKey.findProgramAddressSync([enc(SEEDS.call), pmMarket.toBuffer()], programId)[0];
}

/** Off-curve ATA of the caller authority PDA: receives the pm-AMM creator fee. */
export function callerAuthorityUsdc(caller: PublicKey, mint = MUSDC_MINT, programId = CRIER_PROGRAM_ID): PublicKey {
  return getAssociatedTokenAddressSync(mint, callerAuthorityPda(caller, programId), true);
}
