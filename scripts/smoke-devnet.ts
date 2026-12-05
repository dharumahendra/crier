/**
 * Devnet end-to-end smoke test (plan T1.8 gate):
 *   create SOL call (~16 min) + initial liquidity in ONE tx (relayer pays rent)
 *   -> Back + Fade swaps (creator fee to the caller PDA)
 *   -> wait for end_ts -> permissionless resolve from the sponsor Pyth feed
 *   -> settle winnings -> caller withdraws fees (treasury split) -> LP residuals
 *
 *   CRIER_KEYPAIR=<dev wallet> pnpm --filter @crier/scripts smoke
 *
 * Roles: dev wallet = relayer (fee payer) + trader + treasury; caller = fresh
 * keypair per run (saved under target/smoke/, gitignored, devnet dust only).
 * Results are appended to docs/devnet-smoke.md.
 */
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { BN } from "@anchor-lang/core";
import {
  ComputeBudgetProgram,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  FEEDS,
  METAPLEX_PROGRAM_ID,
  MUSDC_DECIMALS,
  MUSDC_MINT,
  callPda,
  callerAuthorityPda,
  callerAuthorityUsdc,
  callerProfilePda,
  configPda,
  decodePriceUpdateV2,
  feedIdBytes,
  initialPriceBps,
  priceToNumber,
} from "@crier/core";
import { explorerAddr, explorerTx, setup, sleep } from "./lib/env";

const REPO = join(__dirname, "..");
const FEED = FEEDS.SOL;
const DURATION_SECS = 16 * 60;
const LIQUIDITY = 50; // mUSDC, spec FR-26 minimum
const BACK = 2; // mUSDC
const FADE = 1; // mUSDC
const raw = (usdc: number) => Math.round(usdc * 10 ** MUSDC_DECIMALS);

const log: string[] = [];
function step(label: string, sig?: string, extra = "") {
  const line = sig ? `| ${label} | [${sig.slice(0, 12)}…](${explorerTx(sig)}) | ${extra} |` : `| ${label} | – | ${extra} |`;
  log.push(line);
  console.log(label, sig ? explorerTx(sig) : "", extra);
}

async function main() {
  const { connection, wallet, provider, program, pm } = setup();
  const relayer = wallet;
  const caller = Keypair.generate();
  const smokeDir = join(REPO, "target", "smoke");
  mkdirSync(smokeDir, { recursive: true });
  writeFileSync(join(smokeDir, `caller-${caller.publicKey.toBase58()}.json`), JSON.stringify(Array.from(caller.secretKey)));
  console.log("caller:", caller.publicKey.toBase58());

  const send = async (ixs: TransactionInstruction[], signers: Keypair[] = [], cu = 1_400_000) => {
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs);
    return provider.sendAndConfirm(tx, signers, { commitment: "confirmed" });
  };

  // 1. Fund the caller: a little SOL (LP position rent) + liquidity mUSDC.
  const relayerUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, relayer.publicKey);
  const callerUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, caller.publicKey);
  const fundSig = await send([
    SystemProgram.transfer({ fromPubkey: relayer.publicKey, toPubkey: caller.publicKey, lamports: 0.01 * LAMPORTS_PER_SOL }),
    createAssociatedTokenAccountIdempotentInstruction(relayer.publicKey, callerUsdc, caller.publicKey, MUSDC_MINT),
    createTransferCheckedInstruction(relayerUsdc, MUSDC_MINT, callerUsdc, relayer.publicKey, raw(LIQUIDITY + 1), MUSDC_DECIMALS),
  ]);
  step("fund caller (0.01 SOL + 51 mUSDC)", fundSig);

  // 2. Read the sponsor feed, choose a target just above spot, fair initial price.
  const feedAcc = await connection.getAccountInfo(FEED.priceAccount);
  if (!feedAcc) throw new Error("SOL feed account missing");
  const px = decodePriceUpdateV2(feedAcc.data);
  const spot = priceToNumber(px.price, px.expo);
  const slot = await connection.getSlot();
  const chainNow = (await connection.getBlockTime(slot)) ?? Math.floor(Date.now() / 1000);
  const endTs = chainNow + DURATION_SECS;
  const targetCents = Math.round(spot * 100 * 1.001); // +0.1%: a coin flip over 16 minutes
  const target = targetCents / 100;
  const bps = initialPriceBps({ spot, target, endTs, now: chainNow, sigmaBps: FEED.sigmaBps, direction: "above" });
  console.log({ spot, target, feedAgeSecs: chainNow - px.publishTime, endTs, initialPriceBps: bps });

  // 3. create_call + authority ATA + deposit_liquidity in one tx, relayer pays.
  const marketId = new BN(randomBytes(6)); // 48-bit: safe as a JS number for the SDK
  const market = pm.marketPda(BigInt(marketId.toString()));
  const yesMint = pm.yesMint(market);
  const noMint = pm.noMint(market);
  const call = callPda(market, program.programId);
  const authority = callerAuthorityPda(caller.publicKey, program.programId);
  const authorityUsdc = callerAuthorityUsdc(caller.publicKey, MUSDC_MINT, program.programId);
  const hhmm = new Date(endTs * 1000).toISOString().slice(11, 16);
  const name = `SOL>${target.toFixed(2)} ${hhmm}Z`;

  const createIx = await program.methods
    .createCall({
      marketId,
      feedId: feedIdBytes(FEED.feedId),
      direction: { above: {} },
      targetPrice: new BN(targetCents),
      targetExpo: -2,
      endTs: new BN(endTs),
      initialPriceBps: bps,
      name,
      thesisHash: new Array(32).fill(0),
    })
    .accountsPartial({
      caller: caller.publicKey,
      payer: relayer.publicKey,
      config: configPda(program.programId),
      callerAuthority: authority,
      callerProfile: callerProfilePda(caller.publicKey, program.programId),
      call,
      priceUpdate: FEED.priceAccount,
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
  const depositIx = await pm.ix.depositLiquidity({ signer: caller.publicKey, market, amount: raw(LIQUIDITY) });
  const ataIx = createAssociatedTokenAccountIdempotentInstruction(relayer.publicKey, authorityUsdc, authority, MUSDC_MINT);
  const createTx = new Transaction().add(
    // create_call ~205k CU + ATA ~18k + pm-AMM deposit_liquidity (heavy math).
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    createIx,
    ataIx,
    depositIx,
  );
  createTx.feePayer = relayer.publicKey;
  createTx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  const size = createTx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
  console.log("create tx size:", size, "bytes (limit 1232)");
  const balBefore = await connection.getBalance(relayer.publicKey);
  const createSig = await provider.sendAndConfirm(createTx, [caller], { commitment: "confirmed" });
  const relayerCost = balBefore - (await connection.getBalance(relayer.publicKey));
  const cuUsed = (await connection.getTransaction(createSig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }))?.meta?.computeUnitsConsumed;
  step("create_call + authority ATA + deposit 50 mUSDC", createSig, `tx ${size} B, ${cuUsed} CU, relayer cost ${(relayerCost / LAMPORTS_PER_SOL).toFixed(4)} SOL, bps ${bps}`);

  // 4. Back (YES) and Fade (NO) from the trader; creator fee goes to the PDA ATA.
  const backSig = await pm.send.swap(market, "usdcToYes", raw(BACK), 1);
  step(`Back ${BACK} mUSDC (usdcToYes)`, backSig);
  const fadeSig = await pm.send.swap(market, "usdcToNo", raw(FADE), 1);
  step(`Fade ${FADE} mUSDC (usdcToNo)`, fadeSig);
  const feeBal = (await getAccount(connection, authorityUsdc)).amount;
  step("creator fee in caller PDA ATA", undefined, `${Number(feeBal) / 1e6} mUSDC (expect 1% of ${BACK + FADE})`);

  // 5. Wait for end_ts and a feed publish inside [end_ts, end_ts + delay].
  console.log(`waiting until end_ts ${new Date(endTs * 1000).toISOString()} ...`);
  for (;;) {
    const acc = await connection.getAccountInfo(FEED.priceAccount);
    const p = decodePriceUpdateV2(acc!.data);
    if (p.publishTime >= endTs) {
      if (p.publishTime > endTs + FEED.maxPublishDelay) throw new Error(`missed window: publish ${p.publishTime}`);
      console.log("feed published at", p.publishTime, "price", priceToNumber(p.price, p.expo));
      break;
    }
    await sleep(Math.max(2_000, Math.min(30_000, (endTs - Math.floor(Date.now() / 1000)) * 500)));
  }

  // 6. Permissionless resolve (signed by the dev wallet as an arbitrary resolver).
  const resolveSig = await program.methods
    .resolveCall()
    .accountsPartial({
      resolver: relayer.publicKey,
      config: configPda(program.programId),
      call,
      callerProfile: callerProfilePda(caller.publicKey, program.programId),
      callerAuthority: authority,
      market,
      priceUpdate: FEED.priceAccount,
    })
    .rpc();
  const c = await program.account.call.fetch(call);
  const outcome = "yes" in c.outcome ? "YES" : "no" in c.outcome ? "NO" : "PENDING";
  step("resolve_call (permissionless)", resolveSig, `outcome ${outcome}, resolved price ${priceToNumber(BigInt(c.resolvedPrice.toString()), c.resolvedExpo)} vs target ${target}`);

  // 7. Trader settles (holds both YES and NO; winning side pays 1:1).
  const usdcBefore = (await getAccount(connection, relayerUsdc)).amount;
  const claimSig = await pm.send.claimWinnings(market);
  const paid = (await getAccount(connection, relayerUsdc)).amount - usdcBefore;
  step("claim_winnings (settle)", claimSig, `paid ${Number(paid) / 1e6} mUSDC`);

  // 8. Caller withdraws fees: 80% caller, 20% treasury (= dev wallet).
  const withdrawSig = await program.methods
    .withdrawFees()
    .accountsPartial({
      caller: caller.publicKey,
      config: configPda(program.programId),
      callerProfile: callerProfilePda(caller.publicKey, program.programId),
      callerAuthority: authority,
      authorityUsdc,
      callerUsdc,
      treasuryUsdc: relayerUsdc,
    })
    .signers([caller])
    .rpc();
  step("withdraw_fees (80/20 caller/treasury)", withdrawSig);

  // 9. Caller pulls LP residuals (needs its YES/NO ATAs).
  try {
    const lpSig = await send(
      [
        createAssociatedTokenAccountIdempotentInstruction(relayer.publicKey, getAssociatedTokenAddressSync(yesMint, caller.publicKey), caller.publicKey, yesMint),
        createAssociatedTokenAccountIdempotentInstruction(relayer.publicKey, getAssociatedTokenAddressSync(noMint, caller.publicKey), caller.publicKey, noMint),
        await pm.ix.claimLpResiduals({ signer: caller.publicKey, market }),
      ],
      [caller],
    );
    step("claim_lp_residuals (caller)", lpSig);
  } catch (e) {
    step("claim_lp_residuals (caller)", undefined, `FAILED: ${(e as Error).message.split("\n")[0]}`);
  }

  const profile = await program.account.callerProfile.fetch(callerProfilePda(caller.publicKey, program.programId));
  step(
    "caller profile",
    undefined,
    `calls ${profile.callsTotal}, won ${profile.callsWon}, lost ${profile.callsLost}, open ${profile.openCalls}, fees withdrawn ${profile.feesWithdrawn.toNumber() / 1e6} mUSDC`,
  );

  const doc = join(REPO, "docs", "devnet-smoke.md");
  if (!existsSync(doc)) {
    writeFileSync(
      doc,
      "# Devnet smoke runs\n\nGenerated by `scripts/smoke-devnet.ts` (plan T1.8 gate). Devnet only; mUSDC has no value.\n",
    );
  }
  appendFileSync(
    doc,
    [
      "",
      `## Run ${new Date().toISOString()}`,
      "",
      `- Program: [${program.programId.toBase58()}](${explorerAddr(program.programId)})`,
      `- Caller: \`${caller.publicKey.toBase58()}\` · Call: [${call.toBase58()}](${explorerAddr(call)}) · pm-AMM market: [${market.toBase58()}](${explorerAddr(market)}) (id ${marketId.toString()})`,
      `- Market: "${name}", spot at create ${spot.toFixed(4)}, target ${target}, end ${new Date(endTs * 1000).toISOString()}`,
      "",
      "| Step | Tx | Notes |",
      "|---|---|---|",
      ...log,
      "",
    ].join("\n"),
  );
  console.log("SMOKE OK, written to docs/devnet-smoke.md");
}

main().catch((e) => {
  console.error(e);
  if (e?.logs) console.error(e.logs.join("\n"));
  process.exit(1);
});
