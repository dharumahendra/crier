import { describe, expect, it } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PROTOCOL_DAO } from "@pm-amm/sdk";
import {
  COPY_MAX_OPEN,
  COPY_MIN_AMOUNT_RAW,
  COPY_SLIPPAGE_BPS,
  STAKE_WINDOW_SECS,
  buildCopyExecuteIx,
  buildCopyOpenIxs,
  buildSettleStakeIxs,
  buildStakeIxs,
  copyMinOutput,
  copyPositionPda,
  copyTraderPda,
  copyTraderUsdc,
  copyVaultPda,
  planVaultJobs,
  stakeOutcome,
  stakePda,
  stakeVaultPda,
  stakeWindowLeft,
  stakeWindowSecs,
} from "./vaults";
import { createClients } from "./builders";
import { Connection } from "@solana/web3.js";
import { CRIER_PROGRAM_ID, MUSDC_MINT } from "./constants";
import { callerAuthorityUsdc, callPda } from "./pda";

const clients = createClients(new Connection("http://127.0.0.1:8899"));
const caller = Keypair.generate().publicKey;
const follower = Keypair.generate().publicKey;
const market = Keypair.generate().publicKey;
const call = callPda(market);

describe("vault PDAs", () => {
  it("match the program seeds", () => {
    const vault = copyVaultPda(follower, caller);
    expect(vault.equals(PublicKey.findProgramAddressSync([Buffer.from("copy"), follower.toBuffer(), caller.toBuffer()], CRIER_PROGRAM_ID)[0])).toBe(true);
    const trader = copyTraderPda(vault);
    expect(PublicKey.isOnCurve(trader.toBytes())).toBe(false);
    expect(copyTraderUsdc(vault).equals(getAssociatedTokenAddressSync(MUSDC_MINT, trader, true))).toBe(true);
    expect(copyPositionPda(vault, call).equals(PublicKey.findProgramAddressSync([Buffer.from("copy_pos"), vault.toBuffer(), call.toBuffer()], CRIER_PROGRAM_ID)[0])).toBe(true);
    expect(stakePda(call).equals(PublicKey.findProgramAddressSync([Buffer.from("stake"), call.toBuffer()], CRIER_PROGRAM_ID)[0])).toBe(true);
    expect(stakeVaultPda(call).equals(PublicKey.findProgramAddressSync([Buffer.from("stake_vault"), call.toBuffer()], CRIER_PROGRAM_ID)[0])).toBe(true);
  });
});

describe("copyMinOutput", () => {
  it("mirrors the program bound (2% fee, 5% slippage)", () => {
    expect(COPY_SLIPPAGE_BPS).toBe(500);
    expect(copyMinOutput(10_000_000n, 3_500, false)).toBe(26_666_666n);
    expect(copyMinOutput(10_000_000n, 3_500, true)).toBe(14_358_974n);
  });
});

describe("stake helpers", () => {
  it("window and outcome", () => {
    expect(stakeWindowLeft(1_000, 1_000 + 30, 1_000 + 3_600)).toBe(STAKE_WINDOW_SECS - 30);
    expect(stakeWindowLeft(1_000, 1_000 + STAKE_WINDOW_SECS + 1, 1_000 + 3_600)).toBe(0);
    // B7: a 16-minute call only allows its first quarter (240 s)
    expect(stakeWindowSecs(1_000, 1_000 + 960)).toBe(240);
    expect(stakeWindowLeft(1_000, 1_000 + 200, 1_000 + 960)).toBe(40);
    expect(stakeWindowLeft(1_000, 1_000 + 241, 1_000 + 960)).toBe(0);
    expect(stakeOutcome({ status: "open", outcome: "pending", adminResolved: false })).toBe("locked");
    expect(stakeOutcome({ status: "resolved", outcome: "yes", adminResolved: false })).toBe("returned");
    expect(stakeOutcome({ status: "resolved", outcome: "no", adminResolved: false })).toBe("forfeited");
    expect(stakeOutcome({ status: "resolved", outcome: "no", adminResolved: true })).toBe("refunded");
    expect(stakeOutcome({ status: "stale", outcome: "pending", adminResolved: false })).toBe("locked");
  });
});

describe("planVaultJobs", () => {
  const now = 10_000;
  const other = Keypair.generate().publicKey;
  const c = (k: PublicKey, created: number, status: "open" | "resolved" | "stale" = "open", end = now + 3600) => ({ caller: k, status, createdTs: created, endTs: end });
  const vault = (o: Partial<import("./vaults").CopyVaultAccount> = {}) => ({
    address: copyVaultPda(follower, caller),
    follower,
    caller,
    amountPerCall: 2_000_000n,
    maxOpen: 2,
    open: 0,
    fade: false,
    active: true,
    executed: 0,
    ...o,
  });
  const key = () => Keypair.generate().publicKey;

  it("copies fresh calls of the vault's caller, oldest first, within slots and cash", () => {
    const [a, b, d, old, theirs] = [key(), key(), key(), key(), key()];
    const calls = new Map([
      [b.toBase58(), c(caller, now - 60)],
      [a.toBase58(), c(caller, now - 120)],
      [d.toBase58(), c(caller, now - 10)],
      [old.toBase58(), c(caller, now - 601)],
      [theirs.toBase58(), c(other, now - 5)],
    ]);
    const v = vault();
    const cash = new Map([[v.address.toBase58(), 10_000_000n]]);
    const plan = planVaultJobs({ now, calls, vaults: [v], positions: [], stakes: [], traderUsdc: cash });
    expect(plan.execute.map((e) => e.call)).toEqual([a.toBase58(), b.toBase58()]);

    const poor = planVaultJobs({ now, calls, vaults: [v], positions: [], stakes: [], traderUsdc: new Map([[v.address.toBase58(), 3_000_000n]]) });
    expect(poor.execute).toHaveLength(1);
    expect(planVaultJobs({ now, calls, vaults: [vault({ active: false })], positions: [], stakes: [], traderUsdc: cash }).execute).toHaveLength(0);
    expect(planVaultJobs({ now, calls, vaults: [vault({ open: 2 })], positions: [], stakes: [], traderUsdc: cash }).execute).toHaveLength(0);
  });

  it("ignores dust vaults and caps copies per run, so the keeper's rent cannot be drained", () => {
    const calls = new Map(Array.from({ length: 3 }, (_, i) => [key().toBase58(), c(caller, now - 10 - i)] as const));
    const dust = vault({ amountPerCall: COPY_MIN_AMOUNT_RAW - 1n });
    const cash = new Map([[dust.address.toBase58(), 10_000_000n]]);
    expect(planVaultJobs({ now, calls, vaults: [dust], positions: [], stakes: [], traderUsdc: cash }).execute).toHaveLength(0);

    const many = Array.from({ length: 5 }, () => {
      const f = Keypair.generate().publicKey;
      return vault({ address: copyVaultPda(f, caller), follower: f, maxOpen: 3 });
    });
    const rich = new Map(many.map((v) => [v.address.toBase58(), 100_000_000n]));
    expect(planVaultJobs({ now, calls, vaults: many, positions: [], stakes: [], traderUsdc: rich }).execute).toHaveLength(15);
    const capped = planVaultJobs({ now, calls, vaults: many, positions: [], stakes: [], traderUsdc: rich, maxExecute: 4 });
    expect(capped.execute).toHaveLength(4);
    // The oldest call goes first across vaults, so a cap still covers the call about to leave its window.
    const oldest = [...calls.entries()].sort((a, b) => a[1].createdTs - b[1].createdTs)[0][0];
    expect(capped.execute.every((e) => e.call === oldest)).toBe(true);
  });

  it("skips calls the vault already holds; settles resolved positions and finished stakes", () => {
    const [a, r, s] = [key(), key(), key()];
    const v = vault();
    const calls = new Map([
      [a.toBase58(), c(caller, now - 30)],
      [r.toBase58(), c(caller, now - 9000, "resolved", now - 100)],
      [s.toBase58(), c(caller, now - 9000, "stale", now - 100)],
    ]);
    const pos = (call: PublicKey) => ({ address: key(), vault: v.address, call, market: key(), payer: key(), amountIn: 1n, createdTs: 0 });
    const stake = (call: PublicKey) => ({ call, caller, amount: 1n, createdTs: 0 });
    const plan = planVaultJobs({
      now,
      calls,
      vaults: [v],
      positions: [pos(a), pos(r)],
      stakes: [stake(a), stake(r), stake(s)],
      traderUsdc: new Map([[v.address.toBase58(), 10_000_000n]]),
    });
    expect(plan.execute).toHaveLength(0);
    expect(plan.settleCopy.map((p) => p.call.toBase58())).toEqual([r.toBase58()]);
    // B4: a stale call's stake waits for the trustless resolution (going stale is no refund)
    expect(plan.settleStake.map((p) => p.call.toBase58())).toEqual([r.toBase58()]);
  });
});

describe("builders", () => {
  it("stake: ATA + stake_on_call with the right accounts", async () => {
    const ixs = await buildStakeIxs(clients, { caller, call, amountRaw: 5_000_000n });
    const ix = ixs[ixs.length - 1];
    expect(ix.programId.equals(CRIER_PROGRAM_ID)).toBe(true);
    const keys = ix.keys.map((k) => k.pubkey.toBase58());
    expect(keys).toContain(stakePda(call).toBase58());
    expect(keys).toContain(stakeVaultPda(call).toBase58());
    expect(ix.keys[0].pubkey.equals(caller) && ix.keys[0].isSigner).toBe(true);
  });

  it("settle stake pays the caller ATA and the treasury ATA", async () => {
    const treasury = Keypair.generate().publicKey;
    const payer = Keypair.generate().publicKey;
    const ixs = await buildSettleStakeIxs(clients, { call, caller, treasury, payer });
    const keys = ixs[ixs.length - 1].keys.map((k) => k.pubkey.toBase58());
    expect(keys).toContain(getAssociatedTokenAddressSync(MUSDC_MINT, caller).toBase58());
    expect(keys).toContain(getAssociatedTokenAddressSync(MUSDC_MINT, treasury).toBase58());
  });

  it("copy open rejects bad settings", async () => {
    await expect(buildCopyOpenIxs(clients, { follower, caller, amountPerCallRaw: 0n, maxOpen: 1, fade: false, depositRaw: 0n })).rejects.toThrow();
    await expect(buildCopyOpenIxs(clients, { follower, caller, amountPerCallRaw: 1n, maxOpen: COPY_MAX_OPEN + 1, fade: false, depositRaw: 0n })).rejects.toThrow();
    await expect(buildCopyOpenIxs(clients, { follower, caller: follower, amountPerCallRaw: 1n, maxOpen: 1, fade: false, depositRaw: 0n })).rejects.toThrow();
    const ixs = await buildCopyOpenIxs(clients, { follower, caller, amountPerCallRaw: 2_000_000n, maxOpen: 2, fade: true, depositRaw: 10_000_000n });
    expect(ixs[ixs.length - 1].keys.map((k) => k.pubkey.toBase58())).toContain(copyVaultPda(follower, caller).toBase58());
  });

  it("copy execute routes fees to the DAO and the caller authority", async () => {
    const vault = copyVaultPda(follower, caller);
    const ix = await buildCopyExecuteIx(clients, {
      executor: Keypair.generate().publicKey,
      vault,
      call: { caller, pmMarket: market },
      marketState: { yesMint: Keypair.generate().publicKey, noMint: Keypair.generate().publicKey },
      minOutputRaw: 12_345_678n,
    });
    // data = 8-byte discriminator + u64 min_output
    expect(ix.data.readBigUInt64LE(8)).toBe(12_345_678n);
    const keys = ix.keys.map((k) => k.pubkey.toBase58());
    expect(keys).toContain(getAssociatedTokenAddressSync(MUSDC_MINT, PROTOCOL_DAO, true).toBase58());
    expect(keys).toContain(callerAuthorityUsdc(caller).toBase58());
    expect(keys).toContain(copyPositionPda(vault, call).toBase58());
  });
});
