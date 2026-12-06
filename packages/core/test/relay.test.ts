import { describe, expect, it } from "vitest";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { buildCreateCallIxs, createClients } from "../src/builders";
import { validateRelayTx } from "../src/relay";
import { MUSDC_MINT } from "../src/constants";

const clients = createClients(new Connection("http://127.0.0.1:1"));
const callerKp = Keypair.generate();
const relayerKp = Keypair.generate();
const caller = callerKp.publicKey;
const relayer = relayerKp.publicKey;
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

async function txWith(mutate?: (ixs: TransactionInstruction[]) => TransactionInstruction[], opts: { sign?: boolean; feePayer?: Keypair } = {}) {
  const built = await buildCreateCallIxs(clients, input);
  const ixs = mutate ? mutate([...built.instructions]) : built.instructions;
  const tx = new Transaction({ feePayer: (opts.feePayer ?? relayerKp).publicKey, recentBlockhash: "11111111111111111111111111111111" }).add(...ixs);
  if (opts.sign !== false) tx.partialSign(callerKp);
  return { tx, built };
}

describe("validateRelayTx", () => {
  it("TC-R01 accepts a genuine create call signed by the caller", async () => {
    const { tx, built } = await txWith();
    const r = validateRelayTx(tx, relayer);
    expect(r).toMatchObject({ ok: true });
    if (r.ok) {
      expect(r.caller.equals(caller)).toBe(true);
      expect(r.market.equals(built.market)).toBe(true);
    }
  });

  it("TC-R02 rejects an extra SOL transfer from the relayer", async () => {
    const { tx } = await txWith((ixs) => [...ixs, SystemProgram.transfer({ fromPubkey: relayer, toPubkey: caller, lamports: 1 })]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("TC-R03 rejects a transaction without the caller's signature", async () => {
    const { tx } = await txWith(undefined, { sign: false });
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false, error: expect.stringMatching(/signature/i) });
  });

  it("rejects a forged caller signature", async () => {
    const { tx } = await txWith();
    tx.signatures.find((s) => s.publicKey.equals(caller))!.signature = Buffer.alloc(64, 7);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects when the relayer is not the fee payer", async () => {
    const { tx } = await txWith(undefined, { feePayer: callerKp });
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects a token transfer, even from the caller", async () => {
    const from = getAssociatedTokenAddressSync(MUSDC_MINT, caller);
    const { tx } = await txWith((ixs) => [...ixs, createTransferInstruction(from, from, caller, 1)]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects an ATA paid by the relayer for anything but the caller authority", async () => {
    const other = Keypair.generate().publicKey;
    const { tx } = await txWith((ixs) => [
      ...ixs,
      createAssociatedTokenAccountIdempotentInstruction(relayer, getAssociatedTokenAddressSync(MUSDC_MINT, other), other, MUSDC_MINT),
    ]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects the relayer as caller", async () => {
    const built = await buildCreateCallIxs(clients, { ...input, caller: relayer });
    const tx = new Transaction({ feePayer: relayer, recentBlockhash: "11111111111111111111111111111111" }).add(...built.instructions);
    tx.partialSign(relayerKp);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects a high priority fee", async () => {
    const { tx } = await txWith((ixs) => [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000_000 }), ...ixs]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false, error: expect.stringMatching(/priority/i) });
  });

  it("rejects a deposit signed by someone other than the caller", async () => {
    const stranger = Keypair.generate();
    const other = await buildCreateCallIxs(clients, { ...input, caller: stranger.publicKey });
    const { tx } = await txWith((ixs) => [...ixs.slice(0, 3), other.instructions[3]]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("rejects duplicated create_call", async () => {
    const { tx } = await txWith((ixs) => [...ixs, ixs[1]]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("presign mode accepts the create tx before the caller signs", async () => {
    const { tx } = await txWith(undefined, { sign: false });
    expect(validateRelayTx(tx, relayer, { callerSigned: false })).toMatchObject({ ok: true });
  });

  it("presign mode still enforces the allowlist", async () => {
    const { tx } = await txWith((ixs) => [...ixs, SystemProgram.transfer({ fromPubkey: relayer, toPubkey: caller, lamports: 1 })], { sign: false });
    expect(validateRelayTx(tx, relayer, { callerSigned: false })).toMatchObject({ ok: false });
  });

  it("accepts a capped compute price a wallet appended after the deposit", async () => {
    const { tx } = await txWith((ixs) => [...ixs, ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 50_000 })]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: true });
  });

  it("rejects two compute limit instructions", async () => {
    const { tx } = await txWith((ixs) => [...ixs, ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 })]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false });
  });

  it("names the unexpected program in the error", async () => {
    const memo = new TransactionInstruction({
      programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      keys: [],
      data: Buffer.from("hi"),
    });
    const { tx } = await txWith((ixs) => [...ixs, memo]);
    expect(validateRelayTx(tx, relayer)).toMatchObject({ ok: false, error: expect.stringMatching(/MemoSq4g/) });
  });
});
