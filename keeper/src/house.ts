/**
 * House calls (HOUSE_CALLS=1): the keeper makes a call every HOUSE_INTERVAL_MIN
 * minutes, alternating SOL and BTC, 1-2% from spot, settling in 4 hours, so the
 * feed always has something live to trade. Self-paid (keeper is caller + payer).
 */
import { type Connection, type Keypair, Transaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  FEEDS,
  MUSDC_MINT,
  buildCreateCallIxs,
  decodePriceUpdateV2,
  pickMarketId,
  priceToNumber,
  tokenAmount,
  toUsdc,
  type AssetSymbol,
  type CallAccount,
  type Clients,
} from "@crier/core";

export const HOUSE = {
  intervalMin: Number(process.env.HOUSE_INTERVAL_MIN ?? 180),
  durationSecs: 4 * 3600,
  liquidityUsdc: Number(process.env.HOUSE_LIQUIDITY ?? 100),
  minSolLamports: 300_000_000,
};

const roundTarget = (asset: AssetSymbol, v: number) => (asset === "BTC" ? Math.round(v / 50) * 50 : Math.round(v * 20) / 20);

export interface HouseDeps {
  conn: Connection;
  clients: Clients;
  keeper: Keypair;
  log: (evt: string, data?: Record<string, unknown>) => void;
}

/** When the keeper last made a call, from chain (survives restarts). */
export function lastHouseCall(calls: Iterable<CallAccount>, keeper: Keypair): CallAccount | null {
  let last: CallAccount | null = null;
  for (const c of calls) if (c.caller.equals(keeper.publicKey) && (!last || c.createdTs > last.createdTs)) last = c;
  return last;
}

async function ensureUsdc({ conn, keeper, log }: HouseDeps, need: number) {
  const ata = getAssociatedTokenAddressSync(MUSDC_MINT, keeper.publicKey);
  const bal = toUsdc(tokenAmount((await conn.getAccountInfo(ata))?.data) ?? 0n);
  if (bal >= need) return true;
  const r = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: keeper.publicKey.toBase58(), role: "player" }),
  });
  const j = await r.json().catch(() => ({}));
  log("house_faucet", { ok: r.ok, error: j.error });
  if (!r.ok) return false;
  await conn.confirmTransaction(j.signature, "confirmed");
  return true;
}

export async function maybeHouseCall(deps: HouseDeps, calls: Iterable<CallAccount>): Promise<void> {
  const { conn, clients, keeper, log } = deps;
  const now = Math.floor(Date.now() / 1000);
  const last = lastHouseCall(calls, keeper);
  if (last && now - last.createdTs < HOUSE.intervalMin * 60) return;
  if ((await conn.getBalance(keeper.publicKey)) < HOUSE.minSolLamports) {
    log("house_skip_low_sol");
    return;
  }
  if (!(await ensureUsdc(deps, HOUSE.liquidityUsdc))) return;

  const asset: AssetSymbol = last?.asset === "SOL" ? "BTC" : "SOL";
  const info = await conn.getAccountInfo(FEEDS[asset].priceAccount);
  if (!info) return;
  const p = decodePriceUpdateV2(info.data);
  const spot = priceToNumber(p.price, p.expo);
  const direction = Math.random() < 0.5 ? "above" : "below";
  const dist = 0.01 + Math.random() * 0.01;
  const target = roundTarget(asset, spot * (direction === "above" ? 1 + dist : 1 - dist));
  const marketId = await pickMarketId(clients);
  const built = await buildCreateCallIxs(clients, {
    caller: keeper.publicKey,
    payer: keeper.publicKey,
    asset,
    direction,
    target,
    endTs: now + HOUSE.durationSecs,
    liquidityUsdc: HOUSE.liquidityUsdc,
    spot,
    pricePublishTime: p.publishTime,
    now,
    marketId,
    priorityMicroLamports: 10_000,
  });
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: keeper.publicKey, blockhash, lastValidBlockHeight }).add(
    ...built.instructions,
  );
  tx.sign(keeper);
  const sig = await conn.sendRawTransaction(tx.serialize(), { maxRetries: 3 });
  const r = await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  log(r.value.err ? "house_failed" : "house_created", { asset, direction, target, call: built.call.toBase58(), sig, err: r.value.err });
}
