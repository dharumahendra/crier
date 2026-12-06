import { AccountLayout, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, TransactionMessage, VersionedTransaction, type TransactionInstruction } from "@solana/web3.js";
import { CU_SWAP, type Clients } from "./builders";
import { ComputeBudgetProgram } from "@solana/web3.js";
import { MUSDC_DECIMALS, MUSDC_MINT } from "./constants";
import { DEFAULT_SLIPPAGE_BPS, type MarketState, type Side } from "./quote";

/** Raw SPL token amount from account data (null if the account does not exist). */
export function tokenAmount(data: Buffer | Uint8Array | null | undefined): bigint | null {
  if (!data || data.length < AccountLayout.span) return null;
  return AccountLayout.decode(Uint8Array.from(data).slice(0, AccountLayout.span)).amount;
}

export interface Position {
  yesRaw: bigint;
  noRaw: bigint;
  usdcRaw: bigint;
}

/** The wallet's YES, NO and mUSDC balances for one market (one RPC call). */
export async function fetchPosition(clients: Clients, owner: PublicKey, m: Pick<MarketState, "yesMint" | "noMint">): Promise<Position> {
  const keys = [m.yesMint, m.noMint, MUSDC_MINT].map((mint) => getAssociatedTokenAddressSync(mint, owner));
  const infos = await clients.connection.getMultipleAccountsInfo(keys);
  const [yesRaw, noRaw, usdcRaw] = infos.map((i) => tokenAmount(i?.data) ?? 0n);
  return { yesRaw, noRaw, usdcRaw };
}

export async function buildSellIx(
  clients: Clients,
  p: { signer: PublicKey; market: PublicKey; marketState: MarketState; side: Side; amountRaw: bigint; minOutRaw: bigint },
): Promise<TransactionInstruction> {
  return clients.pm.ix.swap({
    signer: p.signer,
    market: p.market,
    direction: p.side === "yes" ? "yesToUsdc" : "noToUsdc",
    amountIn: p.amountRaw,
    minOutput: p.minOutRaw,
    creatorAuthority: p.marketState.authority,
  });
}

export interface SellQuote {
  side: Side;
  amountRaw: bigint;
  expectedOutRaw: bigint;
  minOutRaw: bigint;
  /** mUSDC per token after the 2% fee. */
  avgPrice: number;
}

/**
 * Exact sell quote: simulate the swap with minOutput 0 and read the seller's
 * mUSDC account afterwards. Includes accrual and the fee on the output leg.
 */
export async function quoteSellBySim(
  clients: Clients,
  p: { signer: PublicKey; market: PublicKey; marketState: MarketState; side: Side; amountRaw: bigint; slippageBps?: number },
): Promise<SellQuote> {
  if (p.amountRaw <= 0n) throw new Error("amount must be > 0");
  const usdcAta = getAssociatedTokenAddressSync(MUSDC_MINT, p.signer);
  const ix = await buildSellIx(clients, { ...p, minOutRaw: 0n });
  const { blockhash } = await clients.connection.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({
    payerKey: p.signer,
    recentBlockhash: blockhash,
    instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: CU_SWAP }), ix],
  }).compileToV0Message();
  const [pre, sim] = await Promise.all([
    clients.connection.getAccountInfo(usdcAta, "processed"),
    clients.connection.simulateTransaction(new VersionedTransaction(msg), {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "processed",
      accounts: { encoding: "base64", addresses: [usdcAta.toBase58()] },
    }),
  ]);
  if (sim.value.err) throw new Error(`sell simulation failed: ${JSON.stringify(sim.value.err)}`);
  const postData = sim.value.accounts?.[0]?.data?.[0];
  const post = tokenAmount(postData ? Buffer.from(postData, "base64") : null);
  if (post === null) throw new Error("sell simulation returned no mUSDC account");
  const expectedOutRaw = post - (tokenAmount(pre?.data) ?? 0n);
  if (expectedOutRaw <= 0n) throw new Error("sell would return nothing");
  const slip = BigInt(p.slippageBps ?? DEFAULT_SLIPPAGE_BPS);
  return {
    side: p.side,
    amountRaw: p.amountRaw,
    expectedOutRaw,
    minOutRaw: (expectedOutRaw * (10_000n - slip)) / 10_000n,
    avgPrice: Number(expectedOutRaw) / Number(p.amountRaw),
  };
}

export const toUsdc = (raw: bigint | number) => Number(raw) / 10 ** MUSDC_DECIMALS;
