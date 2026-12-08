/**
 * G2 cranks: execute copy-back vaults on a caller's fresh calls, settle copy
 * positions and caller stakes once calls end. All three are permissionless;
 * the keeper only pays rent for copy positions, refunded at settlement.
 */
import { AccountLayout } from "@solana/spl-token";
import type { Connection, Keypair, TransactionInstruction } from "@solana/web3.js";
import {
  buildCopyExecuteIx,
  buildCopySettleIx,
  buildSettleStakeIxs,
  copyCu,
  copyTraderUsdc,
  fetchCopyPositions,
  fetchCopyVaults,
  fetchStakes,
  planVaultJobs,
  type CallAccount,
  type Clients,
  type ConfigAccount,
} from "@crier/core";
import { copiesAllowed, VAULT_MIN_SOL_DEFAULT } from "./floor";

export interface VaultCtx {
  conn: Connection;
  clients: Clients;
  keeper: Keypair;
  config: ConfigAccount;
  send: (ixs: TransactionInstruction[], label: string, ref: string) => Promise<"ok" | "done-by-other" | "failed">;
  log: (evt: string, data?: Record<string, unknown>) => void;
}

/** Jobs that failed are retried at most this often, so a stuck one cannot spin. */
const RETRY_MS = 60_000;
const failedAt = new Map<string, number>();

async function attempt(key: string, run: () => Promise<"ok" | "done-by-other" | "failed">) {
  const last = failedAt.get(key);
  if (last && Date.now() - last < RETRY_MS) return;
  const r = await run().catch(() => "failed" as const);
  if (r === "failed") failedAt.set(key, Date.now());
  else failedAt.delete(key);
}

export async function runVaultJobs(ctx: VaultCtx, calls: Map<string, CallAccount>): Promise<void> {
  const { conn, clients, keeper, config } = ctx;
  const [vaults, positions, stakes] = await Promise.all([fetchCopyVaults(conn, {}), fetchCopyPositions(conn), fetchStakes(conn)]);
  if (!vaults.length && !positions.length && !stakes.length) return;

  const traderUsdc = new Map<string, bigint>();
  if (vaults.length) {
    const infos = await conn.getMultipleAccountsInfo(vaults.map((v) => copyTraderUsdc(v.address)), "confirmed");
    vaults.forEach((v, i) => {
      const info = infos[i];
      traderUsdc.set(v.address.toBase58(), info ? AccountLayout.decode(info.data).amount : 0n);
    });
  }

  const now = Math.floor(Date.now() / 1000);
  const plan = planVaultJobs({ now, calls, vaults, positions, stakes, traderUsdc });

  if (plan.execute.length) {
    const lamports = await conn.getBalance(keeper.publicKey, "confirmed").catch(() => 0);
    const floor = Number(process.env.VAULT_MIN_SOL ?? VAULT_MIN_SOL_DEFAULT);
    if (!copiesAllowed(lamports, floor)) {
      ctx.log("vault_copies_paused", { reason: "keeper_low_sol", sol: lamports / 1e9, skipped: plan.execute.length });
      plan.execute = [];
    }
  }

  for (const job of plan.execute) {
    const call = calls.get(job.call)!;
    const key = `exec:${job.vault.address.toBase58()}:${job.call}`;
    await attempt(key, async () => {
      const ix = await buildCopyExecuteIx(clients, {
        executor: keeper.publicKey,
        vault: job.vault.address,
        call,
        marketState: { yesMint: clients.pm.yesMint(call.pmMarket), noMint: clients.pm.noMint(call.pmMarket) },
      });
      return ctx.send([copyCu(), ix], "copy_execute", key);
    });
  }

  for (const position of plan.settleCopy) {
    const key = `csettle:${position.address.toBase58()}`;
    await attempt(key, async () => {
      const ix = await buildCopySettleIx(clients, {
        cranker: keeper.publicKey,
        position,
        marketState: { yesMint: clients.pm.yesMint(position.market), noMint: clients.pm.noMint(position.market) },
      });
      return ctx.send([copyCu(), ix], "copy_settle", key);
    });
  }

  for (const stake of plan.settleStake) {
    const key = `ssettle:${stake.call.toBase58()}`;
    await attempt(key, async () => {
      const ixs = await buildSettleStakeIxs(clients, { call: stake.call, caller: stake.caller, treasury: config.treasury, payer: keeper.publicKey });
      return ctx.send(ixs, "settle_stake", key);
    });
  }

  if (plan.execute.length || plan.settleCopy.length || plan.settleStake.length) {
    ctx.log("vault_jobs", { execute: plan.execute.length, settleCopy: plan.settleCopy.length, settleStake: plan.settleStake.length });
  }
}
