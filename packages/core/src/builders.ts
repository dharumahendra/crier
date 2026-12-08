import { BN, Program, type Provider } from "@anchor-lang/core";
import {
  ComputeBudgetProgram,
  type Connection,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PmAmmClient } from "@pm-amm/sdk";
import type { Crier } from "./idl/crier";
import crierIdlJson from "./idl/crier.json";
import {
  FEEDS,
  METAPLEX_PROGRAM_ID,
  MUSDC_DECIMALS,
  MUSDC_MINT,
  PM_AMM_PROGRAM_ID,
  feedIdBytes,
  type AssetSymbol,
} from "./constants";
import { callerAuthorityPda, callerAuthorityUsdc, callerProfilePda, callPda, configPda } from "./pda";
import { initialPriceBps, type Direction } from "./fairPrice";
import { validateCallInput, type CallInput, type CallInputError } from "./validate";
import type { CallAccount } from "./accounts";
import type { BuyQuote, MarketState } from "./quote";

/** create_call ~205k + ATA ~18k + deposit_liquidity ~550k CU (measured on devnet). */
export const CU_CREATE_CALL = 1_400_000;
/** pm-AMM swap ~700k CU (simulated on devnet). */
export const CU_SWAP = 1_000_000;
export const CU_HEAVY = 1_400_000;
/** Targets are stored in cents. */
export const TARGET_EXPO = -2;

export interface Clients {
  connection: Connection;
  program: Program<Crier>;
  pm: PmAmmClient;
}

/** Read-only clients: builders only need coders and PDA helpers, never a wallet. */
export function createClients(connection: Connection): Clients {
  const provider = { connection } as Provider;
  return {
    connection,
    program: new Program<Crier>(crierIdlJson as Crier, provider),
    pm: PmAmmClient.readOnly(connection, PM_AMM_PROGRAM_ID, MUSDC_MINT),
  };
}

export class CallValidationError extends Error {
  constructor(public readonly errors: CallInputError[]) {
    super(errors.map((e) => `${e.code}: ${e.message}`).join("; "));
    this.name = "CallValidationError";
  }
}

const cu = (units: number, microLamports?: number) => [
  ComputeBudgetProgram.setComputeUnitLimit({ units }),
  ...(microLamports ? [ComputeBudgetProgram.setComputeUnitPrice({ microLamports })] : []),
];
const raw = (usdc: number) => Math.round(usdc * 10 ** MUSDC_DECIMALS);

export function defaultMarketName(asset: AssetSymbol, direction: Direction, target: number, endTs: number): string {
  const d = new Date(endTs * 1000).toISOString(); // 2026-12-08T21:00:00.000Z
  return `${asset}${direction === "above" ? ">" : "<"}${target.toFixed(2)} ${d.slice(5, 10)} ${d.slice(11, 16)}Z`;
}

/** SHA-256 of the thesis text; the text itself lives off-chain. */
export async function hashThesis(text: string): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return new Uint8Array(digest);
}

/** Random 53-bit market id (JS-number safe) whose pm-AMM market PDA is unused. */
export async function pickMarketId(clients: Clients, attempts = 5): Promise<bigint> {
  for (let i = 0; i < attempts; i++) {
    const w = globalThis.crypto.getRandomValues(new Uint32Array(2));
    const id = BigInt(w[0] & 0x1f_ffff) * 2n ** 32n + BigInt(w[1]);
    if (id === 0n) continue;
    const info = await clients.connection.getAccountInfo(clients.pm.marketPda(id));
    if (!info) return id;
  }
  throw new Error("could not find a free market id");
}

export interface CreateCallParams extends Omit<CallInput, "name"> {
  caller: PublicKey;
  /** Relayer (fee payer + rent); may equal caller for self-paid creates. */
  payer: PublicKey;
  marketId: bigint;
  name?: string;
  thesisHash?: Uint8Array | number[];
  priorityMicroLamports?: number;
}

export interface CreateCallBuild {
  instructions: TransactionInstruction[];
  marketId: bigint;
  market: PublicKey;
  call: PublicKey;
  initialPriceBps: number;
  name: string;
  targetCents: bigint;
}

/**
 * One transaction: create_call (relayer pays rent and tops up the caller
 * authority PDA) + idempotent ATA of the PDA (creator fee account) +
 * deposit_liquidity from the caller. A call never exists without liquidity.
 */
export async function buildCreateCallIxs(clients: Clients, p: CreateCallParams): Promise<CreateCallBuild> {
  const targetCents = BigInt(Math.round(p.target * 100));
  const target = Number(targetCents) / 100;
  const name = p.name ?? defaultMarketName(p.asset, p.direction, target, p.endTs);
  const check = validateCallInput({ ...p, target, name });
  if (!check.ok) throw new CallValidationError(check.errors);

  const feed = FEEDS[p.asset];
  const bps = initialPriceBps({
    spot: p.spot,
    target,
    endTs: p.endTs,
    now: p.now,
    sigmaBps: feed.sigmaBps,
    direction: p.direction,
  });
  const { program, pm } = clients;
  const market = pm.marketPda(p.marketId);
  const yesMint = pm.yesMint(market);
  const noMint = pm.noMint(market);
  const call = callPda(market);
  const authority = callerAuthorityPda(p.caller);
  const thesis = p.thesisHash ? Array.from(p.thesisHash) : new Array<number>(32).fill(0);
  if (thesis.length !== 32) throw new Error("thesisHash must be 32 bytes");

  const createIx = await program.methods
    .createCall({
      marketId: new BN(p.marketId.toString()),
      feedId: feedIdBytes(feed.feedId),
      direction: p.direction === "above" ? { above: {} } : { below: {} },
      targetPrice: new BN(targetCents.toString()),
      targetExpo: TARGET_EXPO,
      endTs: new BN(p.endTs),
      initialPriceBps: bps,
      name,
      thesisHash: thesis,
    })
    .accountsPartial({
      caller: p.caller,
      payer: p.payer,
      config: configPda(),
      callerAuthority: authority,
      callerProfile: callerProfilePda(p.caller),
      call,
      priceUpdate: feed.priceAccount,
      market,
      collateralMint: MUSDC_MINT,
      yesMint,
      noMint,
      vault: pm.marketVault(market),
      yesMetadata: pm.metadataPda(yesMint),
      noMetadata: pm.metadataPda(noMint),
      tokenMetadataProgram: METAPLEX_PROGRAM_ID,
    })
    .instruction();
  const ataIx = createAssociatedTokenAccountIdempotentInstruction(p.payer, callerAuthorityUsdc(p.caller), authority, MUSDC_MINT);
  const depositIx = await pm.ix.depositLiquidity({ signer: p.caller, market, amount: raw(p.liquidityUsdc) });

  return {
    instructions: [...cu(CU_CREATE_CALL, p.priorityMicroLamports), createIx, ataIx, depositIx],
    marketId: p.marketId,
    market,
    call,
    initialPriceBps: bps,
    name,
    targetCents,
  };
}

function feedFor(call: Pick<CallAccount, "asset" | "feedId">) {
  if (!call.asset) throw new Error(`feed ${call.feedId} is not a known asset`);
  return FEEDS[call.asset];
}

/** Permissionless: anyone (keeper, follower, caller) can resolve after end_ts. */
export async function buildResolveIx(
  clients: Clients,
  p: { call: Pick<CallAccount, "caller" | "pmMarket" | "asset" | "feedId">; resolver: PublicKey },
): Promise<TransactionInstruction> {
  return clients.program.methods
    .resolveCall()
    .accountsPartial({
      resolver: p.resolver,
      config: configPda(),
      call: callPda(p.call.pmMarket),
      callerProfile: callerProfilePda(p.call.caller),
      callerAuthority: callerAuthorityPda(p.call.caller),
      market: p.call.pmMarket,
      priceUpdate: feedFor(p.call).priceAccount,
    })
    .instruction();
}

/**
 * B4, permissionless: resolve an Open or Stale call from a posted, fully verified
 * Pyth update that is the first price at or after end_ts.
 */
export async function buildResolveExactIx(
  clients: Clients,
  p: { call: Pick<CallAccount, "caller" | "pmMarket">; resolver: PublicKey; priceUpdate: PublicKey },
): Promise<TransactionInstruction> {
  return clients.program.methods
    .resolveCallExact()
    .accountsPartial({
      resolver: p.resolver,
      config: configPda(),
      call: callPda(p.call.pmMarket),
      callerProfile: callerProfilePda(p.call.caller),
      callerAuthority: callerAuthorityPda(p.call.caller),
      market: p.call.pmMarket,
      priceUpdate: p.priceUpdate,
    })
    .instruction();
}

/** Permissionless: after end_ts + void_after with no resolution. */
export async function buildMarkStaleIx(
  clients: Clients,
  p: { call: Pick<CallAccount, "caller" | "pmMarket"> },
): Promise<TransactionInstruction> {
  return clients.program.methods
    .markStale()
    .accountsPartial({
      config: configPda(),
      call: callPda(p.call.pmMarket),
      callerProfile: callerProfilePda(p.call.caller),
    })
    .instruction();
}

/** Caller pulls accrued creator fees: fee_split_bps to treasury, rest to the caller. */
export async function buildWithdrawFeesIxs(
  clients: Clients,
  p: { caller: PublicKey; treasury: PublicKey },
): Promise<TransactionInstruction[]> {
  const callerUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, p.caller);
  const ix = await clients.program.methods
    .withdrawFees()
    .accountsPartial({
      caller: p.caller,
      config: configPda(),
      callerProfile: callerProfilePda(p.caller),
      callerAuthority: callerAuthorityPda(p.caller),
      authorityUsdc: callerAuthorityUsdc(p.caller),
      callerUsdc,
      treasuryUsdc: getAssociatedTokenAddressSync(MUSDC_MINT, p.treasury),
    })
    .instruction();
  return [createAssociatedTokenAccountIdempotentInstruction(p.caller, callerUsdc, p.caller, MUSDC_MINT), ix];
}

function outcomeAtas(signer: PublicKey, m: Pick<MarketState, "yesMint" | "noMint">) {
  return [
    createAssociatedTokenAccountIdempotentInstruction(signer, getAssociatedTokenAddressSync(m.yesMint, signer), signer, m.yesMint),
    createAssociatedTokenAccountIdempotentInstruction(signer, getAssociatedTokenAddressSync(m.noMint, signer), signer, m.noMint),
  ];
}

/** Back (YES) or Fade (NO) with mUSDC, sized and bounded by `quoteBuy`. */
export async function buildBuyIxs(
  clients: Clients,
  p: { signer: PublicKey; market: PublicKey; marketState: MarketState; quote: BuyQuote; priorityMicroLamports?: number },
): Promise<TransactionInstruction[]> {
  const swap = await clients.pm.ix.swap({
    signer: p.signer,
    market: p.market,
    direction: p.quote.side === "yes" ? "usdcToYes" : "usdcToNo",
    amountIn: p.quote.amountInRaw,
    minOutput: p.quote.minOutRaw,
    creatorAuthority: p.marketState.authority,
  });
  return [...cu(CU_SWAP, p.priorityMicroLamports), ...outcomeAtas(p.signer, p.marketState), swap];
}

/** After resolution: burn all YES/NO, receive 1 mUSDC per winning token. */
export async function buildSettleIxs(
  clients: Clients,
  p: { signer: PublicKey; market: PublicKey; marketState: MarketState },
): Promise<TransactionInstruction[]> {
  const claim = await clients.pm.ix.claimWinnings({ signer: p.signer, market: p.market });
  return [...cu(CU_HEAVY), ...outcomeAtas(p.signer, p.marketState), claim];
}

/**
 * LP exit after resolution: claim_lp_residuals mints the LP's YES/NO share,
 * then claim_winnings converts the winning side to mUSDC, in one tx.
 */
export async function buildLpExitIxs(
  clients: Clients,
  p: { signer: PublicKey; market: PublicKey; marketState: MarketState },
): Promise<TransactionInstruction[]> {
  const residuals = await clients.pm.ix.claimLpResiduals({ signer: p.signer, market: p.market });
  const claim = await clients.pm.ix.claimWinnings({ signer: p.signer, market: p.market });
  return [...cu(CU_HEAVY), ...outcomeAtas(p.signer, p.marketState), residuals, claim];
}
