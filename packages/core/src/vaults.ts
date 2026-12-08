/**
 * B1 stage 2 (caller stake) and D2 (copy-back vaults): PDAs, decoders, builders.
 * Mirrors programs/crier/src/instructions/{stake,copy}.rs.
 */
import { BN, BorshAccountsCoder, type Idl } from "@anchor-lang/core";
import { type Connection, PublicKey, type TransactionInstruction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PROTOCOL_DAO } from "@pm-amm/sdk";
import bs58 from "bs58";
import crierIdlJson from "./idl/crier.json";
import { CRIER_PROGRAM_ID, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "./constants";
import { callerAuthorityUsdc, callPda, configPda } from "./pda";
import { CU_HEAVY, type Clients } from "./builders";
import { ComputeBudgetProgram } from "@solana/web3.js";
import type { CallAccount } from "./accounts";
import { quoteBuy, type MarketState } from "./quote";

export const STAKE_WINDOW_SECS = 10 * 60;
export const COPY_WINDOW_SECS = 10 * 60;
export const COPY_MAX_OPEN = 3;
export const COPY_SLIPPAGE_BPS = 500;
/** Keeper-side floor per copy: dust vaults would make the keeper pay rent for nothing. */
export const COPY_MIN_AMOUNT_RAW = 1_000_000n;
/** Keeper-side cap on copies per run (each locks ~0.006 SOL of keeper rent until settle). */
export const COPY_MAX_EXECUTE_PER_RUN = 20;
const PM_SWAP_FEE_BPS = 200n;

const enc = (s: string) => Buffer.from(s, "utf8");
const pda = (seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, CRIER_PROGRAM_ID)[0];

export const stakePda = (call: PublicKey) => pda([enc("stake"), call.toBuffer()]);
export const stakeVaultPda = (call: PublicKey) => pda([enc("stake_vault"), call.toBuffer()]);
export const copyVaultPda = (follower: PublicKey, caller: PublicKey) => pda([enc("copy"), follower.toBuffer(), caller.toBuffer()]);
/** Data-less signer of a vault's swaps; owns its mUSDC and YES/NO accounts. */
export const copyTraderPda = (vault: PublicKey) => pda([enc("copy_trader"), vault.toBuffer()]);
export const copyTraderUsdc = (vault: PublicKey) => getAssociatedTokenAddressSync(MUSDC_MINT, copyTraderPda(vault), true);
export const copyPositionPda = (vault: PublicKey, call: PublicKey) => pda([enc("copy_pos"), vault.toBuffer(), call.toBuffer()]);

// ------------------------------------------------------------------ pure helpers

/** Least tokens a copy accepts (program: copy_min_output). Raw 6-dp units. */
export function copyMinOutput(amountInRaw: bigint, initialPriceBps: number, fade: boolean): bigint {
  const side = BigInt(fade ? 10_000 - initialPriceBps : initialPriceBps);
  if (side <= 0n) throw new Error("side price is zero");
  return (amountInRaw * (10_000n - PM_SWAP_FEE_BPS) * 10_000n) / (side * BigInt(10_000 + COPY_SLIPPAGE_BPS));
}

/** B3: the keeper's tolerance below its exact quote of the pool it just read. */
export const COPY_QUOTE_TOLERANCE_BPS = 100;

/**
 * B3: `min_output` the keeper passes to copy_execute: its exact quote (with
 * pm-AMM accrual) less 1%, so a front-run of more than 1% makes the copy fail
 * instead of filling worse. Null when even the quote is under the program's
 * floor (opening price + 5%): the copy would fail, so skip it this round.
 */
export function copyExecuteMinOutput(p: {
  market: MarketState;
  now: number;
  amountInRaw: bigint;
  fade: boolean;
  initialPriceBps: number;
}): bigint | null {
  const floor = copyMinOutput(p.amountInRaw, p.initialPriceBps, p.fade);
  let q;
  try {
    q = quoteBuy({ market: p.market, now: p.now, amountUsdc: Number(p.amountInRaw) / 1e6, side: p.fade ? "no" : "yes", slippageBps: COPY_QUOTE_TOLERANCE_BPS });
  } catch {
    return null;
  }
  if (BigInt(q.expectedOutRaw) < floor) return null;
  const min = BigInt(q.minOutRaw);
  return min > floor ? min : floor;
}

/** B7 (program stake_window_end): 10 minutes or the call's first quarter, whichever is shorter. */
export function stakeWindowSecs(createdTs: number, endTs: number): number {
  return Math.min(STAKE_WINDOW_SECS, Math.trunc((endTs - createdTs) / 4));
}

/** Seconds left for the caller to stake on a call (0 when closed). */
export function stakeWindowLeft(createdTs: number, now: number, endTs: number): number {
  return Math.max(0, Math.min(createdTs + stakeWindowSecs(createdTs, endTs), endTs) - now);
}

export type StakeOutcome = "locked" | "returned" | "forfeited" | "refunded";

export function stakeOutcome(call: Pick<CallAccount, "status" | "outcome" | "adminResolved">): StakeOutcome {
  // A stale call still settles from the first Pyth price after its end (B4); only the retired admin path refunded.
  if (call.status === "open" || call.status === "stale") return "locked";
  if (call.adminResolved) return "refunded";
  return call.outcome === "yes" ? "returned" : "forfeited";
}

// ------------------------------------------------------------------ decoders

const coder = new BorshAccountsCoder(crierIdlJson as unknown as Idl);
const num = (v: { toString(): string }) => Number(v.toString());
const big = (v: { toString(): string }) => BigInt(v.toString());

export interface StakeAccount {
  call: PublicKey;
  caller: PublicKey;
  amount: bigint;
  createdTs: number;
}

export interface CopyVaultAccount {
  address: PublicKey;
  follower: PublicKey;
  caller: PublicKey;
  amountPerCall: bigint;
  maxOpen: number;
  open: number;
  fade: boolean;
  active: boolean;
  executed: number;
}

export interface CopyPositionAccount {
  address: PublicKey;
  vault: PublicKey;
  call: PublicKey;
  market: PublicKey;
  payer: PublicKey;
  amountIn: bigint;
  createdTs: number;
}

export function decodeStake(data: Buffer | Uint8Array): StakeAccount {
  const a = coder.decode("Stake", Buffer.from(data));
  return { call: a.call, caller: a.caller, amount: big(a.amount), createdTs: num(a.created_ts) };
}

export function decodeCopyVault(address: PublicKey, data: Buffer | Uint8Array): CopyVaultAccount {
  const a = coder.decode("CopyVault", Buffer.from(data));
  return {
    address,
    follower: a.follower,
    caller: a.caller,
    amountPerCall: big(a.amount_per_call),
    maxOpen: a.max_open,
    open: a.open,
    fade: a.fade,
    active: a.active,
    executed: a.executed,
  };
}

export function decodeCopyPosition(address: PublicKey, data: Buffer | Uint8Array): CopyPositionAccount {
  const a = coder.decode("CopyPosition", Buffer.from(data));
  return { address, vault: a.vault, call: a.call, market: a.market, payer: a.payer, amountIn: big(a.amount_in), createdTs: num(a.created_ts) };
}

const DISC = {
  stake: coder.accountDiscriminator("Stake"),
  copyVault: coder.accountDiscriminator("CopyVault"),
  copyPosition: coder.accountDiscriminator("CopyPosition"),
};

async function scan(connection: Connection, disc: Buffer, offset?: number, key?: PublicKey) {
  const filters: any[] = [{ memcmp: { offset: 0, bytes: bs58.encode(disc) } }];
  if (key && offset !== undefined) filters.push({ memcmp: { offset, bytes: key.toBase58() } });
  return connection.getProgramAccounts(CRIER_PROGRAM_ID, { filters, commitment: "confirmed" });
}

export async function fetchStake(connection: Connection, call: PublicKey): Promise<StakeAccount | null> {
  const info = await connection.getAccountInfo(stakePda(call), "confirmed");
  return info ? decodeStake(info.data) : null;
}

/** Every unsettled stake (keeper). */
export async function fetchStakes(connection: Connection): Promise<StakeAccount[]> {
  const rows = await scan(connection, DISC.stake);
  return rows.map((r) => decodeStake(r.account.data));
}

/** Vaults copying `caller` (offset 40) or owned by `follower` (offset 8). */
export async function fetchCopyVaults(connection: Connection, by: { caller?: PublicKey; follower?: PublicKey }): Promise<CopyVaultAccount[]> {
  const rows = by.caller
    ? await scan(connection, DISC.copyVault, 40, by.caller)
    : by.follower
      ? await scan(connection, DISC.copyVault, 8, by.follower)
      : await scan(connection, DISC.copyVault);
  return rows.map((r) => decodeCopyVault(r.pubkey, r.account.data));
}

export async function fetchCopyPositions(connection: Connection, vault?: PublicKey): Promise<CopyPositionAccount[]> {
  const rows = await scan(connection, DISC.copyPosition, vault ? 8 : undefined, vault);
  return rows.map((r) => decodeCopyPosition(r.pubkey, r.account.data));
}

// ------------------------------------------------------------------ stake builders

const usdcAta = (owner: PublicKey) => getAssociatedTokenAddressSync(MUSDC_MINT, owner, true);

export async function buildStakeIxs(clients: Clients, p: { caller: PublicKey; call: PublicKey; amountRaw: bigint }): Promise<TransactionInstruction[]> {
  if (p.amountRaw <= 0n) throw new Error("stake must be positive");
  const ix = await clients.program.methods
    .stakeOnCall(new BN(p.amountRaw.toString()))
    .accountsPartial({
      caller: p.caller,
      config: configPda(),
      call: p.call,
      stake: stakePda(p.call),
      stakeVault: stakeVaultPda(p.call),
      collateralMint: MUSDC_MINT,
      callerUsdc: usdcAta(p.caller),
    })
    .instruction();
  return [ix];
}

/** Permissionless; `payer` creates the caller/treasury ATAs if missing. */
export async function buildSettleStakeIxs(
  clients: Clients,
  p: { call: PublicKey; caller: PublicKey; treasury: PublicKey; payer: PublicKey },
): Promise<TransactionInstruction[]> {
  const callerUsdc = usdcAta(p.caller);
  const treasuryUsdc = usdcAta(p.treasury);
  const ix = await clients.program.methods
    .settleStake()
    .accountsPartial({
      config: configPda(),
      call: p.call,
      stake: stakePda(p.call),
      stakeVault: stakeVaultPda(p.call),
      caller: p.caller,
      callerUsdc,
      treasuryUsdc,
    })
    .instruction();
  return [
    createAssociatedTokenAccountIdempotentInstruction(p.payer, callerUsdc, p.caller, MUSDC_MINT),
    createAssociatedTokenAccountIdempotentInstruction(p.payer, treasuryUsdc, p.treasury, MUSDC_MINT),
    ix,
  ];
}

// ------------------------------------------------------------------ copy builders

export interface CopySettings {
  amountPerCallRaw: bigint;
  maxOpen: number;
  fade: boolean;
}

function checkSettings(s: CopySettings) {
  if (s.amountPerCallRaw <= 0n) throw new Error("amount per call must be positive");
  if (!Number.isInteger(s.maxOpen) || s.maxOpen < 1 || s.maxOpen > COPY_MAX_OPEN) throw new Error(`max open must be 1-${COPY_MAX_OPEN}`);
}

export async function buildCopyOpenIxs(
  clients: Clients,
  p: CopySettings & { follower: PublicKey; caller: PublicKey; depositRaw: bigint },
): Promise<TransactionInstruction[]> {
  checkSettings(p);
  if (p.follower.equals(p.caller)) throw new Error("cannot copy yourself");
  const vault = copyVaultPda(p.follower, p.caller);
  const ix = await clients.program.methods
    .copyOpen(new BN(p.amountPerCallRaw.toString()), p.maxOpen, p.fade, new BN(p.depositRaw.toString()))
    .accountsPartial({
      follower: p.follower,
      config: configPda(),
      caller: p.caller,
      vault,
      trader: copyTraderPda(vault),
      traderUsdc: copyTraderUsdc(vault),
      collateralMint: MUSDC_MINT,
      followerUsdc: usdcAta(p.follower),
    })
    .instruction();
  return [ix];
}

export async function buildCopyUpdateIx(
  clients: Clients,
  p: CopySettings & { follower: PublicKey; vault: PublicKey; active: boolean },
): Promise<TransactionInstruction> {
  checkSettings(p);
  return clients.program.methods
    .copyUpdate(new BN(p.amountPerCallRaw.toString()), p.maxOpen, p.fade, p.active)
    .accountsPartial({ follower: p.follower, vault: p.vault })
    .instruction();
}

export async function buildCopyFundsIx(
  clients: Clients,
  p: { follower: PublicKey; vault: PublicKey; amountRaw: bigint; withdraw: boolean },
): Promise<TransactionInstruction> {
  if (p.amountRaw <= 0n) throw new Error("amount must be positive");
  const m = p.withdraw ? clients.program.methods.copyWithdraw(new BN(p.amountRaw.toString())) : clients.program.methods.copyDeposit(new BN(p.amountRaw.toString()));
  return m
    .accountsPartial({
      follower: p.follower,
      config: configPda(),
      vault: p.vault,
      trader: copyTraderPda(p.vault),
      traderUsdc: copyTraderUsdc(p.vault),
      followerUsdc: usdcAta(p.follower),
    })
    .instruction();
}

export async function buildCopyCloseIx(clients: Clients, p: { follower: PublicKey; vault: PublicKey }): Promise<TransactionInstruction> {
  return clients.program.methods
    .copyClose()
    .accountsPartial({
      follower: p.follower,
      config: configPda(),
      vault: p.vault,
      trader: copyTraderPda(p.vault),
      traderUsdc: copyTraderUsdc(p.vault),
      followerUsdc: usdcAta(p.follower),
    })
    .instruction();
}

interface MarketMints {
  yesMint: PublicKey;
  noMint: PublicKey;
}

/** Keeper or the vault's follower (B3): buy the vault's side of a new call of its caller. */
export async function buildCopyExecuteIx(
  clients: Clients,
  p: { executor: PublicKey; vault: PublicKey; call: Pick<CallAccount, "caller" | "pmMarket">; marketState: MarketMints; minOutputRaw: bigint },
): Promise<TransactionInstruction> {
  const trader = copyTraderPda(p.vault);
  const call = callPda(p.call.pmMarket);
  return clients.program.methods
    .copyExecute(new BN(p.minOutputRaw.toString()))
    .accountsPartial({
      executor: p.executor,
      config: configPda(),
      vault: p.vault,
      trader,
      call,
      position: copyPositionPda(p.vault, call),
      market: p.call.pmMarket,
      collateralMint: MUSDC_MINT,
      yesMint: p.marketState.yesMint,
      noMint: p.marketState.noMint,
      pmVault: clients.pm.marketVault(p.call.pmMarket),
      traderUsdc: usdcAta(trader),
      traderYes: getAssociatedTokenAddressSync(p.marketState.yesMint, trader, true),
      traderNo: getAssociatedTokenAddressSync(p.marketState.noMint, trader, true),
      daoUsdc: usdcAta(PROTOCOL_DAO),
      creatorUsdc: callerAuthorityUsdc(p.call.caller),
      pmAmmProgram: PM_AMM_PROGRAM_ID,
    })
    .instruction();
}

/** Permissionless after resolution: claim into the vault, refund rent to `payer`. */
export async function buildCopySettleIx(
  clients: Clients,
  p: { cranker: PublicKey; position: CopyPositionAccount; marketState: MarketMints },
): Promise<TransactionInstruction> {
  const trader = copyTraderPda(p.position.vault);
  return clients.program.methods
    .copySettle()
    .accountsPartial({
      cranker: p.cranker,
      config: configPda(),
      vault: p.position.vault,
      trader,
      call: p.position.call,
      position: p.position.address,
      payer: p.position.payer,
      market: p.position.market,
      collateralMint: MUSDC_MINT,
      yesMint: p.marketState.yesMint,
      noMint: p.marketState.noMint,
      pmVault: clients.pm.marketVault(p.position.market),
      traderUsdc: usdcAta(trader),
      traderYes: getAssociatedTokenAddressSync(p.marketState.yesMint, trader, true),
      traderNo: getAssociatedTokenAddressSync(p.marketState.noMint, trader, true),
      pmAmmProgram: PM_AMM_PROGRAM_ID,
    })
    .instruction();
}

export const copyCu = () => ComputeBudgetProgram.setComputeUnitLimit({ units: CU_HEAVY });

// ------------------------------------------------------------------ keeper planner

export interface VaultJobs {
  execute: { vault: CopyVaultAccount; call: string }[];
  settleCopy: CopyPositionAccount[];
  settleStake: StakeAccount[];
}

/**
 * What the keeper should crank this round. Pure: mirrors the program checks so
 * the keeper never sends a transaction that would fail. `traderUsdc` is each
 * vault's idle mUSDC (raw), keyed by vault address.
 */
export function planVaultJobs(input: {
  now: number;
  calls: Map<string, Pick<CallAccount, "caller" | "status" | "createdTs" | "endTs">>;
  vaults: CopyVaultAccount[];
  positions: CopyPositionAccount[];
  stakes: StakeAccount[];
  traderUsdc: Map<string, bigint>;
  maxExecute?: number;
}): VaultJobs {
  const { now, calls } = input;
  const held = new Set(input.positions.map((p) => `${p.vault.toBase58()}:${p.call.toBase58()}`));
  const candidates: (VaultJobs["execute"][number] & { createdTs: number })[] = [];
  for (const v of input.vaults) {
    if (!v.active || v.open >= v.maxOpen || v.amountPerCall < COPY_MIN_AMOUNT_RAW) continue;
    let slots = v.maxOpen - v.open;
    let cash = input.traderUsdc.get(v.address.toBase58()) ?? 0n;
    const fresh = [...calls.entries()]
      .filter(([addr, c]) =>
        c.caller.equals(v.caller) &&
        c.status === "open" &&
        now < c.endTs &&
        now <= c.createdTs + COPY_WINDOW_SECS &&
        !held.has(`${v.address.toBase58()}:${addr}`))
      .sort((a, b) => a[1].createdTs - b[1].createdTs);
    for (const [addr, c] of fresh) {
      if (slots <= 0 || cash < v.amountPerCall) break;
      candidates.push({ vault: v, call: addr, createdTs: c.createdTs });
      slots--;
      cash -= v.amountPerCall;
    }
  }
  // Oldest call first across all vaults: under the cap, the call closest to the end of its window goes first.
  const execute = candidates
    .sort((a, b) => a.createdTs - b.createdTs)
    .slice(0, input.maxExecute ?? COPY_MAX_EXECUTE_PER_RUN)
    .map(({ vault, call }) => ({ vault, call }));
  const settleCopy = input.positions.filter((p) => calls.get(p.call.toBase58())?.status === "resolved");
  const settleStake = input.stakes.filter((s) => calls.get(s.call.toBase58())?.status === "resolved");
  return { execute, settleCopy, settleStake };
}