/**
 * Devnet smoke test for G2 (caller stake B1 stage 2, copy-back vaults D2):
 *   follower opens a copy vault on a fresh caller -> caller creates a call and
 *   stakes on it -> copy_execute buys the follower's side through the trader PDA
 *   -> wait for end_ts -> resolve -> copy_settle + settle_stake -> copy_close.
 *
 *   CRIER_KEYPAIR=<dev wallet> pnpm --filter @crier/scripts exec tsx g2-smoke.ts
 *
 * Dev wallet funds both fresh keypairs (saved under target/smoke/, devnet dust)
 * and pays rent as executor. Results are appended to docs/devnet-smoke.md.
 */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ComputeBudgetProgram, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  FEEDS,
  MUSDC_DECIMALS,
  MUSDC_MINT,
  buildCopyCloseIx,
  buildCopyExecuteIx,
  buildCopyOpenIxs,
  buildCopySettleIx,
  buildCreateCallIxs,
  buildResolveIx,
  buildSettleStakeIxs,
  buildStakeIxs,
  copyPositionPda,
  copyTraderPda,
  copyTraderUsdc,
  copyVaultPda,
  createClients,
  decodeCall,
  decodeCopyPosition,
  decodeCopyVault,
  decodePriceUpdateV2,
  fetchConfig,
  fetchStake,
  pickMarketId,
  priceToNumber,
  tokenAmount,
} from "@crier/core";
import { explorerTx, setup, sleep } from "./lib/env";

const REPO = join(__dirname, "..");
const raw = (usdc: number) => BigInt(Math.round(usdc * 10 ** MUSDC_DECIMALS));
const usd = (r: bigint | null | undefined) => (Number(r ?? 0n) / 1e6).toFixed(6);
const rows: string[] = [];
function step(label: string, sig?: string, extra = "") {
  rows.push(sig ? `| ${label} | [${sig.slice(0, 12)}…](${explorerTx(sig)}) | ${extra} |` : `| ${label} | – | ${extra} |`);
  console.log(label, sig ? explorerTx(sig) : "", extra);
}

async function main() {
  const { connection, wallet: dev, provider } = setup();
  const clients = createClients(connection);
  const config = await fetchConfig(connection);
  const caller = Keypair.generate();
  const follower = Keypair.generate();
  const dir = join(REPO, "target", "smoke");
  mkdirSync(dir, { recursive: true });
  for (const [n, k] of [["g2-caller", caller], ["g2-follower", follower]] as const)
    writeFileSync(join(dir, `${n}-${k.publicKey.toBase58()}.json`), JSON.stringify(Array.from(k.secretKey)));
  console.log("caller", caller.publicKey.toBase58(), "follower", follower.publicKey.toBase58());

  const send = async (ixs: TransactionInstruction[], signers: Keypair[] = [], cu = 1_400_000) =>
    provider.sendAndConfirm(new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: cu }), ...ixs), signers, { commitment: "confirmed" });
  const bal = async (a: PublicKey) => tokenAmount((await connection.getAccountInfo(a, "confirmed"))?.data) ?? 0n;

  // 1. Fund: caller 0.05 SOL + 55 mUSDC (50 liquidity + 2 stake), follower 0.05 SOL + 5 mUSDC.
  const devUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, dev.publicKey);
  const fund = (k: Keypair, usdc: number) => {
    const ata = getAssociatedTokenAddressSync(MUSDC_MINT, k.publicKey);
    return [
      SystemProgram.transfer({ fromPubkey: dev.publicKey, toPubkey: k.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL }),
      createAssociatedTokenAccountIdempotentInstruction(dev.publicKey, ata, k.publicKey, MUSDC_MINT),
      createTransferCheckedInstruction(devUsdc, MUSDC_MINT, ata, dev.publicKey, raw(usdc), MUSDC_DECIMALS),
    ];
  };
  step("fund caller + follower", await send([...fund(caller, 55), ...fund(follower, 5)]));
  const followerUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, follower.publicKey);

  // 2. Follower opens a vault: Back 1 mUSDC per call, max 1 open, deposit 3.
  const vault = copyVaultPda(follower.publicKey, caller.publicKey);
  const openIxs = await buildCopyOpenIxs(clients, { follower: follower.publicKey, caller: caller.publicKey, amountPerCallRaw: raw(1), maxOpen: 1, fade: false, depositRaw: raw(3) });
  // The follower pays its own vault rent; dev is only the fee payer.
  step("copy_open (Back 1/call, deposit 3)", await send(openIxs, [follower], 200_000), `vault ${vault.toBase58()}`);

  // 3. Caller creates a SOL call (17 min, 50 mUSDC liquidity), dev pays rent.
  const px = decodePriceUpdateV2((await connection.getAccountInfo(FEEDS.SOL.priceAccount))!.data);
  const spot = priceToNumber(px.price, px.expo);
  const now = Math.floor(Date.now() / 1000);
  const built = await buildCreateCallIxs(clients, {
    caller: caller.publicKey,
    payer: dev.publicKey,
    asset: "SOL",
    direction: "above",
    target: Math.round(spot * 100 * 1.001) / 100,
    endTs: now + 17 * 60,
    liquidityUsdc: 50,
    spot,
    pricePublishTime: px.publishTime,
    now,
    marketId: await pickMarketId(clients),
  });
  const createTx = new Transaction().add(...built.instructions);
  step("create_call + liquidity", await provider.sendAndConfirm(createTx, [caller], { commitment: "confirmed" }), `call ${built.call.toBase58()}, ${built.initialPriceBps} bps`);

  // 4. Caller stakes 2 mUSDC.
  step("stake_on_call 2 mUSDC", await send(await buildStakeIxs(clients, { caller: caller.publicKey, call: built.call, amountRaw: raw(2) }), [caller], 200_000));
  const st = await fetchStake(connection, built.call);
  if (st?.amount !== raw(2)) throw new Error(`stake not recorded: ${st?.amount}`);

  // 5. B3: a stranger (dev) is refused; then the keeper (SMOKE_EXECUTOR=keeper) or the follower copies.
  const mints = { yesMint: clients.pm.yesMint(built.market), noMint: clients.pm.noMint(built.market) };
  const callRef = { caller: caller.publicKey, pmMarket: built.market };
  const strangerIx = await buildCopyExecuteIx(clients, { executor: dev.publicKey, vault, call: callRef, marketState: mints, minOutputRaw: 0n });
  const refused = await send([strangerIx]).then(() => false, (e) => /NotCopyExecutor|0x178f|6031/.test(String(e)) || String(e).includes("Only the keeper"));
  step("copy_execute by a stranger", undefined, refused ? "refused (NotCopyExecutor)" : "NOT REFUSED");
  if (!refused) throw new Error("a stranger could execute a copy");
  if (process.env.SMOKE_EXECUTOR === "keeper") {
    let landed = false;
    for (let i = 0; i < 18 && !landed; i++) {
      await sleep(10_000);
      landed = !!(await connection.getAccountInfo(copyPositionPda(vault, built.call), "confirmed"));
    }
    step("copy_execute (by the keeper)", undefined, landed ? "position opened by the keeper" : "keeper did not copy within 3 min");
    if (!landed) throw new Error("keeper did not copy");
  } else {
    const execIx = await buildCopyExecuteIx(clients, { executor: follower.publicKey, vault, call: callRef, marketState: mints, minOutputRaw: 0n });
    step("copy_execute (by the follower)", await send([execIx], [follower]));
  }
  const trader = copyTraderPda(vault);
  const yes = await bal(getAssociatedTokenAddressSync(mints.yesMint, trader, true));
  const v1 = decodeCopyVault(vault, (await connection.getAccountInfo(vault, "confirmed"))!.data);
  step("check copy", undefined, `trader YES ${usd(yes)}, idle ${usd(await bal(copyTraderUsdc(vault)))}, open ${v1.open}`);
  if (yes === 0n || v1.open !== 1) throw new Error("copy did not land");

  // 6. Wait for end_ts, then resolve (retry until the feed publishes past end_ts).
  const callAcc = decodeCall((await connection.getAccountInfo(built.call, "confirmed"))!.data);
  const waitSecs = callAcc.endTs - Math.floor(Date.now() / 1000) + 5;
  console.log(`waiting ${waitSecs}s for end_ts`);
  await sleep(Math.max(0, waitSecs) * 1000);
  for (let i = 0; ; i++) {
    const now2 = decodeCall((await connection.getAccountInfo(built.call, "confirmed"))!.data);
    if (now2.status !== "open") {
      step("resolved (by keeper)", undefined, `outcome ${now2.outcome}`);
      break;
    }
    try {
      step("resolve_call", await send([await buildResolveIx(clients, { call: now2, resolver: dev.publicKey })], [], 400_000));
    } catch (e) {
      if (i > 20) throw e;
      await sleep(10_000);
    }
  }
  const resolved = decodeCall((await connection.getAccountInfo(built.call, "confirmed"))!.data);
  step("outcome", undefined, `${resolved.outcome} at ${resolved.resolvedPrice}`);

  // 7. Settle the copy and the stake (permissionless; the new keeper may beat us to it).
  const posAddr = copyPositionPda(vault, built.call);
  const posInfo = await connection.getAccountInfo(posAddr, "confirmed");
  if (posInfo) {
    const position = decodeCopyPosition(posAddr, posInfo.data);
    step("copy_settle", await send([await buildCopySettleIx(clients, { cranker: dev.publicKey, position, marketState: mints })]));
  } else step("copy_settle", undefined, "already settled by the keeper");
  const callerUsdc = getAssociatedTokenAddressSync(MUSDC_MINT, caller.publicKey);
  const before = await bal(callerUsdc);
  if (await fetchStake(connection, built.call)) {
    step("settle_stake", await send(await buildSettleStakeIxs(clients, { call: built.call, caller: caller.publicKey, treasury: config.treasury, payer: dev.publicKey }), [], 200_000));
  } else step("settle_stake", undefined, "already settled by the keeper");
  step("stake result", undefined, `caller mUSDC +${usd((await bal(callerUsdc)) - before)} (expected ${resolved.outcome === "yes" ? "2" : "0"})`);

  // 8. Follower closes the vault and gets everything back.
  const idle = await bal(copyTraderUsdc(vault));
  const fBefore = await bal(followerUsdc);
  step("copy_close", await send([await buildCopyCloseIx(clients, { follower: follower.publicKey, vault })], [follower], 200_000));
  step("vault result", undefined, `idle ${usd(idle)} returned, follower +${usd((await bal(followerUsdc)) - fBefore)} (1 mUSDC copy ${resolved.outcome === "yes" ? `won ${usd(yes)}` : "lost"})`);

  appendFileSync(
    join(REPO, "docs", "devnet-smoke.md"),
    `\n## G2 smoke ${new Date().toISOString()}\n\nCaller \`${caller.publicKey.toBase58()}\`, follower \`${follower.publicKey.toBase58()}\`, call \`${built.call.toBase58()}\`.\n\n| Step | Tx | Note |\n|---|---|---|\n${rows.join("\n")}\n`,
  );
  console.log("G2 SMOKE OK");
}

main().catch((e) => {
  console.error("G2 SMOKE FAILED", e);
  process.exit(1);
});
