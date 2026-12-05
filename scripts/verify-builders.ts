/**
 * Simulates every @crier/core builder against live devnet state (nothing is
 * sent, no signatures needed). Expected custom errors prove the accounts are
 * wired correctly up to the program's own checks.
 *
 *   CRIER_KEYPAIR=<dev wallet> pnpm --filter @crier/scripts exec tsx verify-builders.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import {
  FEEDS,
  buildBuyIxs,
  buildCreateCallIxs,
  buildResolveIx,
  buildWithdrawFeesIxs,
  createClients,
  decodeCall,
  decodeMarket,
  decodePriceUpdateV2,
  pickMarketId,
  priceToNumber,
  quoteBuy,
} from "@crier/core";
import { setup } from "./lib/env";

const SMOKE_CALL = new PublicKey("DXPCXGAbpcBEq74pUCSqYhhHUUeZKiey2v2A3kS7r6Aj");
const SMOKE_CALLER = new PublicKey("XS7sdfdGy4qQAxwY1XDoUX9Ru3ZCZWY4Ezf97YW3W9B");

async function main() {
  const { connection, wallet } = setup();
  const clients = createClients(connection);
  const me = wallet.publicKey;
  let failures = 0;

  async function simulate(label: string, ixs: TransactionInstruction[], expectCustom?: number) {
    const tx = new Transaction().add(...ixs);
    tx.feePayer = me;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    const size = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
    // Legacy-tx simulation without signers skips signature verification.
    const sim = await connection.simulateTransaction(tx);
    const err = sim.value.err as any;
    const custom = err?.InstructionError?.[1]?.Custom as number | undefined;
    const pass = expectCustom === undefined ? !err : custom === expectCustom;
    if (!pass) failures++;
    console.log(
      `${pass ? "PASS" : "FAIL"} ${label}: ${size} B, ${sim.value.unitsConsumed} CU, ${err ? JSON.stringify(err) : "ok"}` +
        (expectCustom !== undefined ? ` (expected custom ${expectCustom})` : ""),
    );
    if (!pass) console.log(sim.value.logs?.slice(-8).join("\n"));
  }

  // 1. create call (self-paid by the dev wallet) with a fresh market id.
  const feed = decodePriceUpdateV2((await connection.getAccountInfo(FEEDS.SOL.priceAccount))!.data);
  const spot = priceToNumber(feed.price, feed.expo);
  const now = (await connection.getBlockTime(await connection.getSlot()))!;
  const created = await buildCreateCallIxs(clients, {
    caller: me,
    payer: me,
    asset: "SOL",
    direction: "below",
    target: spot * 0.97,
    endTs: now + 6 * 3600,
    liquidityUsdc: 50,
    spot,
    pricePublishTime: feed.publishTime,
    now,
    marketId: await pickMarketId(clients),
  });
  await simulate(`create_call+ATA+deposit (bps ${created.initialPriceBps}, "${created.name}")`, created.instructions);

  // 2. Back 5 mUSDC on the open market snapshot used by the quote tests.
  const openAddr = new PublicKey(
    JSON.parse(readFileSync(join(__dirname, "../packages/core/test/fixtures/devnet_open_market.json"), "utf8")).pubkey,
  );
  const market = decodeMarket((await connection.getAccountInfo(openAddr))!.data);
  const quote = quoteBuy({ market, now: Math.floor(Date.now() / 1000), amountUsdc: 5, side: "yes" });
  await simulate("Back 5 mUSDC", await buildBuyIxs(clients, { signer: me, market: openAddr, marketState: market, quote }));

  // 3. Resolve the already-resolved smoke call -> AlreadyResolved (6009).
  const call = decodeCall((await connection.getAccountInfo(SMOKE_CALL))!.data);
  await simulate("resolve resolved call", [await buildResolveIx(clients, { call, resolver: me })], 6009);

  // 4. Withdraw for the smoke caller whose fees were already taken -> NoFees (6019).
  await simulate("withdraw with no fees", await buildWithdrawFeesIxs(clients, { caller: SMOKE_CALLER, treasury: me }), 6019);

  if (failures) throw new Error(`${failures} builder simulation(s) failed`);
  console.log("ALL BUILDERS OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
