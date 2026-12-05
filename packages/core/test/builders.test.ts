import { describe, expect, it } from "vitest";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import { ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  buildBuyIxs,
  buildCreateCallIxs,
  buildLpExitIxs,
  buildMarkStaleIx,
  buildResolveIx,
  buildSettleIxs,
  buildWithdrawFeesIxs,
  CallValidationError,
  createClients,
  defaultMarketName,
  hashThesis,
} from "../src/builders";
import { decodeCall } from "../src/accounts";
import { CRIER_PROGRAM_ID, FEEDS, MUSDC_MINT, PM_AMM_PROGRAM_ID } from "../src/constants";
import { callerAuthorityPda, callerAuthorityUsdc, callerProfilePda, callPda, configPda } from "../src/pda";
import { initialPriceBps } from "../src/fairPrice";
import { decodeMarket, quoteBuy } from "../src/quote";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { devnetFixture } from "./helpers";

// InstructionCoder's interface omits decode(); the Borsh implementation has it.
const ixDecode = (coder: unknown, data: Buffer): any => (coder as { decode(d: Buffer): unknown }).decode(data);

// Offline: builders must not touch the network (unroutable RPC on purpose).
const clients = createClients(new Connection("http://127.0.0.1:1"));
const caller = Keypair.generate().publicKey;
const relayer = Keypair.generate().publicKey;
const NOW = 1_796_480_000;

const input = {
  caller,
  payer: relayer,
  asset: "SOL" as const,
  direction: "above" as const,
  target: 56.5,
  endTs: NOW + 3600,
  liquidityUsdc: 50,
  spot: 54.0162,
  pricePublishTime: NOW - 12,
  now: NOW,
  marketId: 123_456_789n,
};

function txSize(ixs: ReturnType<typeof Array.prototype.slice>, payer: PublicKey) {
  const tx = new Transaction().add(...ixs);
  tx.feePayer = payer;
  tx.recentBlockhash = "11111111111111111111111111111111";
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
}

describe("buildCreateCallIxs", () => {
  it("builds ComputeBudget + create_call + authority ATA + deposit_liquidity", async () => {
    const r = await buildCreateCallIxs(clients, input);
    expect(r.instructions.map((i) => i.programId.toBase58())).toEqual([
      ComputeBudgetProgram.programId.toBase58(),
      CRIER_PROGRAM_ID.toBase58(),
      ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(),
      PM_AMM_PROGRAM_ID.toBase58(),
    ]);
    expect(r.market.equals(clients.pm.marketPda(123_456_789n))).toBe(true);
    expect(r.call.equals(callPda(r.market))).toBe(true);
  });

  it("encodes the call terms and a fair initial price", async () => {
    const r = await buildCreateCallIxs(clients, input);
    const ix = r.instructions[1];
    const decoded = ixDecode(clients.program.coder.instruction, ix.data) as { name: string; data: { args: any } };
    expect(decoded.name).toBe("createCall");
    const a = decoded.data.args;
    expect(a.marketId.toString()).toBe("123456789");
    expect(a.targetPrice.toString()).toBe("5650");
    expect(a.targetExpo).toBe(-2);
    expect(a.endTs.toNumber()).toBe(NOW + 3600);
    expect(Buffer.from(a.feedId).toString("hex")).toBe(FEEDS.SOL.feedId);
    expect("above" in a.direction).toBe(true);
    const expected = initialPriceBps({ spot: input.spot, target: 56.5, endTs: NOW + 3600, now: NOW, sigmaBps: FEEDS.SOL.sigmaBps, direction: "above" });
    expect(a.initialPriceBps).toBe(expected);
    expect(r.initialPriceBps).toBe(expected);
    expect(a.name).toBe(r.name);
  });

  it("makes the relayer pay and the caller sign", async () => {
    const r = await buildCreateCallIxs(clients, input);
    const keys = r.instructions[1].keys;
    const find = (pk: PublicKey) => keys.find((k) => k.pubkey.equals(pk))!;
    expect(find(caller)).toMatchObject({ isSigner: true });
    expect(find(relayer)).toMatchObject({ isSigner: true, isWritable: true });
    expect(keys.some((k) => k.pubkey.equals(configPda()))).toBe(true);
    expect(keys.some((k) => k.pubkey.equals(FEEDS.SOL.priceAccount))).toBe(true);
    // ATA for the caller authority PDA, paid by the relayer.
    const ata = r.instructions[2];
    expect(ata.keys[0].pubkey.equals(relayer)).toBe(true);
    expect(ata.keys[1].pubkey.equals(callerAuthorityUsdc(caller))).toBe(true);
    expect(ata.keys[2].pubkey.equals(callerAuthorityPda(caller))).toBe(true);
    // Liquidity comes from the caller's own mUSDC.
    const dep = r.instructions[3];
    expect(dep.keys[0]).toMatchObject({ isSigner: true });
    expect(dep.keys[0].pubkey.equals(caller)).toBe(true);
  });

  it("fits a legacy transaction with the longest name, for BTC too", async () => {
    for (const asset of ["SOL", "BTC"] as const) {
      const spot = asset === "BTC" ? 104_250.12 : 54.0162;
      const r = await buildCreateCallIxs(clients, { ...input, asset, spot, target: spot * 1.1, name: "x".repeat(32) });
      expect(txSize(r.instructions, relayer)).toBeLessThanOrEqual(1232);
    }
  });

  it("rejects invalid input before building", async () => {
    await expect(buildCreateCallIxs(clients, { ...input, target: 200 })).rejects.toBeInstanceOf(CallValidationError);
    await expect(buildCreateCallIxs(clients, { ...input, endTs: NOW + 600 })).rejects.toThrow(/end_too_soon/);
  });

  it("stores the thesis hash", async () => {
    const h = await hashThesis("SOL breaks out after the unlock");
    expect(h).toHaveLength(32);
    const r = await buildCreateCallIxs(clients, { ...input, thesisHash: h });
    const a = (ixDecode(clients.program.coder.instruction, r.instructions[1].data) as any).data.args;
    expect(Buffer.from(a.thesisHash).equals(Buffer.from(h))).toBe(true);
  });
});

describe("defaultMarketName", () => {
  it("is short and readable", () => {
    const n = defaultMarketName("BTC", "below", 99_500, Date.UTC(2026, 11, 8, 21, 0) / 1000);
    expect(n).toBe("BTC<99500.00 12-08 21:00Z");
    expect(Buffer.byteLength(n)).toBeLessThanOrEqual(32);
  });
});

describe("resolve / stale / withdraw", () => {
  const callAddr = new PublicKey(devnetFixture("call").pubkey);
  const call = decodeCall(devnetFixture("call").data);
  const resolver = Keypair.generate().publicKey;

  it("resolve uses the call's market, sponsor feed and caller PDAs", async () => {
    const ix = await buildResolveIx(clients, { call, resolver });
    const pks = ix.keys.map((k) => k.pubkey.toBase58());
    expect(ix.programId.equals(CRIER_PROGRAM_ID)).toBe(true);
    expect(pks).toContain(callAddr.toBase58());
    expect(pks).toContain(call.pmMarket.toBase58());
    expect(pks).toContain(FEEDS.SOL.priceAccount.toBase58());
    expect(pks).toContain(callerProfilePda(call.caller).toBase58());
    expect(pks).toContain(callerAuthorityPda(call.caller).toBase58());
    expect(ix.keys[0]).toMatchObject({ isSigner: true });
  });

  it("mark_stale needs no signer", async () => {
    const ix = await buildMarkStaleIx(clients, { call });
    expect(ix.keys.every((k) => !k.isSigner)).toBe(true);
  });

  it("withdraw creates the caller ATA and splits to the treasury ATA", async () => {
    const treasury = Keypair.generate().publicKey;
    const ixs = await buildWithdrawFeesIxs(clients, { caller, treasury });
    expect(ixs.map((i) => i.programId.toBase58())).toEqual([ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(), CRIER_PROGRAM_ID.toBase58()]);
    const pks = ixs[1].keys.map((k) => k.pubkey.toBase58());
    expect(pks).toContain(callerAuthorityUsdc(caller).toBase58());
    expect(pks).toContain(getAssociatedTokenAddressSync(MUSDC_MINT, caller).toBase58());
    expect(pks).toContain(getAssociatedTokenAddressSync(MUSDC_MINT, treasury).toBase58());
  });
});

describe("trading builders", () => {
  const open = JSON.parse(readFileSync(join(__dirname, "fixtures", "devnet_open_market.json"), "utf8"));
  const marketAddr = new PublicKey(open.pubkey);
  const market = decodeMarket(Buffer.from(open.data, "base64"));
  const trader = Keypair.generate().publicKey;

  it("Back = YES/NO ATAs + swap with the quoted minimum and creator fee account", async () => {
    const quote = quoteBuy({ market, now: open.slotTime + 2, amountUsdc: 5, side: "yes" });
    const ixs = await buildBuyIxs(clients, { signer: trader, market: marketAddr, marketState: market, quote });
    expect(ixs.map((i) => i.programId.toBase58())).toEqual([
      ComputeBudgetProgram.programId.toBase58(),
      ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(),
      ASSOCIATED_TOKEN_PROGRAM_ID.toBase58(),
      PM_AMM_PROGRAM_ID.toBase58(),
    ]);
    const swap = ixs[3];
    const decoded = ixDecode(clients.pm.program.coder.instruction, swap.data) as any;
    expect(decoded.name).toBe("swap");
    expect(decoded.data.amountIn.toNumber()).toBe(5_000_000);
    expect(decoded.data.minOutput.toNumber()).toBe(quote.minOutRaw);
    expect("usdcToYes" in decoded.data.direction).toBe(true);
    const creatorUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, market.authority, true);
    expect(swap.keys.some((k) => k.pubkey.equals(creatorUsdc))).toBe(true);
  });

  it("Fade swaps usdcToNo", async () => {
    const quote = quoteBuy({ market, now: open.slotTime + 2, amountUsdc: 1, side: "no" });
    const ixs = await buildBuyIxs(clients, { signer: trader, market: marketAddr, marketState: market, quote });
    const decoded = ixDecode(clients.pm.program.coder.instruction, ixs[3].data) as any;
    expect("usdcToNo" in decoded.data.direction).toBe(true);
  });

  it("settle and LP exit", async () => {
    const settle = await buildSettleIxs(clients, { signer: trader, market: marketAddr, marketState: market });
    const names = (ixs: typeof settle) =>
      ixs.filter((i) => i.programId.equals(PM_AMM_PROGRAM_ID)).map((i) => (ixDecode(clients.pm.program.coder.instruction, i.data) as any).name);
    expect(names(settle)).toEqual(["claimWinnings"]);
    const exit = await buildLpExitIxs(clients, { signer: trader, market: marketAddr, marketState: market });
    expect(names(exit)).toEqual(["claimLpResiduals", "claimWinnings"]);
  });
});
