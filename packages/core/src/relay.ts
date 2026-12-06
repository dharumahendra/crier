import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { ComputeBudgetProgram, PublicKey, SystemProgram, type Transaction } from "@solana/web3.js";
import nacl from "tweetnacl";
import crierIdlJson from "./idl/crier.json";
import pmIdlJson from "./idl/pm_amm.json";
import { CRIER_PROGRAM_ID, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "./constants";
import { callerAuthorityPda, callerAuthorityUsdc } from "./pda";

/** Relayer limits on fees it pays for. */
export const RELAY_MAX_CU = 1_400_000;
export const RELAY_MAX_PRIORITY_MICROLAMPORTS = 200_000;

const disc = (idl: { instructions: { name: string; discriminator: number[] }[] }, name: string) =>
  Buffer.from(idl.instructions.find((i) => i.name === name)!.discriminator);
const CREATE_CALL = disc(crierIdlJson as never, "create_call");
const DEPOSIT = disc(pmIdlJson as never, "deposit_liquidity");

// Account positions from the IDLs.
const CC = { caller: 0, payer: 1, callerAuthority: 3, market: 7 } as const;
const DL = { signer: 0, market: 1, collateralMint: 2 } as const;
const ATA = { payer: 0, ata: 1, owner: 2, mint: 3 } as const;

export type RelayCheck =
  | { ok: true; caller: PublicKey; market: PublicKey }
  | { ok: false; error: string };

const fail = (error: string): RelayCheck => ({ ok: false, error });

/**
 * Spec §4.6 allowlist. The relayer signs only:
 *   ComputeBudget (≤ 2, capped) + crier::create_call + ATA create-idempotent
 *   (relayer pays, owner = this caller's authority PDA, mint = mUSDC) +
 *   pm_amm::deposit_liquidity (signer = caller, same market).
 * The relayer key may appear only as fee payer, create_call.payer and ATA payer.
 */
export function validateRelayTx(tx: Transaction, relayer: PublicKey): RelayCheck {
  if (!tx.feePayer?.equals(relayer)) return fail("The relayer must be the fee payer.");
  const ixs = tx.instructions;
  let cb = 0;
  let i = 0;
  for (; i < ixs.length && ixs[i].programId.equals(ComputeBudgetProgram.programId); i++) {
    cb++;
    const d = ixs[i].data;
    if (d[0] === 2) {
      if (d.readUInt32LE(1) > RELAY_MAX_CU) return fail("Compute limit is too high.");
    } else if (d[0] === 3) {
      if (Number(d.readBigUInt64LE(1)) > RELAY_MAX_PRIORITY_MICROLAMPORTS) return fail("Priority fee is too high.");
    } else return fail("Only compute limit and price instructions are allowed.");
  }
  if (cb > 2) return fail("Too many compute budget instructions.");
  const rest = ixs.slice(i);
  if (rest.length !== 3) return fail("Expected exactly create_call, the fee account and the deposit.");
  const [create, ata, deposit] = rest;

  // create_call
  if (!create.programId.equals(CRIER_PROGRAM_ID) || !create.data.subarray(0, 8).equals(CREATE_CALL))
    return fail("First instruction must be Crier create_call.");
  const caller = create.keys[CC.caller]?.pubkey;
  const market = create.keys[CC.market]?.pubkey;
  if (!caller || !market) return fail("create_call is missing accounts.");
  if (caller.equals(relayer)) return fail("The relayer cannot be the caller.");
  if (!create.keys[CC.payer].pubkey.equals(relayer)) return fail("create_call payer must be the relayer.");
  if (!create.keys[CC.callerAuthority].pubkey.equals(callerAuthorityPda(caller))) return fail("Wrong caller authority.");

  // ATA of the caller authority PDA (creator fee account)
  if (!ata.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID) || ata.data.length !== 1 || ata.data[0] !== 1)
    return fail("Second instruction must create the fee account (idempotent).");
  if (
    !ata.keys[ATA.payer].pubkey.equals(relayer) ||
    !ata.keys[ATA.ata].pubkey.equals(callerAuthorityUsdc(caller)) ||
    !ata.keys[ATA.owner].pubkey.equals(callerAuthorityPda(caller)) ||
    !ata.keys[ATA.mint].pubkey.equals(MUSDC_MINT) ||
    !ata.keys[4]?.pubkey.equals(SystemProgram.programId) ||
    !ata.keys[5]?.pubkey.equals(TOKEN_PROGRAM_ID)
  )
    return fail("The fee account must be the caller authority's mUSDC account.");

  // deposit_liquidity
  if (!deposit.programId.equals(PM_AMM_PROGRAM_ID) || !deposit.data.subarray(0, 8).equals(DEPOSIT))
    return fail("Last instruction must be pm-AMM deposit_liquidity.");
  if (!deposit.keys[DL.signer].pubkey.equals(caller)) return fail("The caller must fund the liquidity.");
  if (!deposit.keys[DL.market].pubkey.equals(market)) return fail("Deposit must go to the new market.");
  if (!deposit.keys[DL.collateralMint].pubkey.equals(MUSDC_MINT)) return fail("Deposit must be mUSDC.");

  // Relayer only where allowed.
  const allowed = new Set([`c:${CC.payer}`, `a:${ATA.payer}`]);
  const tag = ["c", "a", "d"];
  for (const [n, ix] of rest.entries())
    for (const [k, meta] of ix.keys.entries())
      if (meta.pubkey.equals(relayer) && !allowed.has(`${tag[n]}:${k}`)) return fail("The relayer account is used where it is not allowed.");

  // Caller signature must be present and valid over this exact message.
  const sig = tx.signatures.find((s) => s.publicKey.equals(caller))?.signature;
  if (!sig) return fail("Missing the caller's signature.");
  if (!nacl.sign.detached.verify(tx.serializeMessage(), sig, caller.toBytes())) return fail("Invalid caller signature.");

  return { ok: true, caller, market };
}
