/**
 * Initialize (or update with --update) the Crier Config on devnet.
 *
 *   CRIER_KEYPAIR=<path to admin keypair> pnpm --filter @crier/scripts init-config [--update]
 *
 * Optional env: CRIER_TREASURY (defaults to the admin wallet), RPC_URL.
 * The signer of init_config becomes admin; the script verifies that afterwards
 * (init_config is first-come on devnet, so a front-run would be detected here).
 */
import { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";
import {
  CONFIG_DEFAULTS,
  FEEDS,
  MUSDC_MINT,
  configPda,
  feedIdBytes,
  symbolBytes,
} from "@crier/core";
import { explorerTx, setup } from "./lib/env";

async function main() {
  const { program, wallet } = setup();
  const update = process.argv.includes("--update");
  const treasury = new PublicKey(process.env.CRIER_TREASURY ?? wallet.publicKey.toBase58());
  const config = configPda(program.programId);

  const params = {
    treasury,
    collateralMint: MUSDC_MINT,
    feeSplitBps: CONFIG_DEFAULTS.feeSplitBps,
    maxCreateAge: new BN(CONFIG_DEFAULTS.maxCreateAge),
    voidAfter: new BN(CONFIG_DEFAULTS.voidAfter),
    maxOpenCalls: CONFIG_DEFAULTS.maxOpenCalls,
    feeds: Object.values(FEEDS).map((f) => ({
      feedId: feedIdBytes(f.feedId),
      symbol: symbolBytes(f.symbol),
      priceAccount: f.priceAccount,
      sigmaBps: f.sigmaBps,
      maxPublishDelay: new BN(f.maxPublishDelay),
    })),
  };

  const existing = await program.account.config.fetchNullable(config);
  let sig: string | undefined;
  if (!existing) {
    sig = await program.methods
      .initConfig(params)
      .accountsPartial({ admin: wallet.publicKey, config })
      .rpc();
    console.log("init_config:", explorerTx(sig));
  } else if (update) {
    sig = await program.methods
      .updateConfig(params)
      .accountsPartial({ admin: wallet.publicKey, config })
      .rpc();
    console.log("update_config:", explorerTx(sig));
  } else {
    console.log("Config already exists; pass --update to overwrite params.");
  }

  const c = await program.account.config.fetch(config);
  if (!c.admin.equals(wallet.publicKey)) {
    throw new Error(`Config admin is ${c.admin.toBase58()}, expected ${wallet.publicKey.toBase58()}`);
  }
  console.log(
    JSON.stringify(
      {
        config: config.toBase58(),
        admin: c.admin.toBase58(),
        treasury: c.treasury.toBase58(),
        collateralMint: c.collateralMint.toBase58(),
        feeSplitBps: c.feeSplitBps,
        maxCreateAge: c.maxCreateAge.toString(),
        voidAfter: c.voidAfter.toString(),
        maxOpenCalls: c.maxOpenCalls,
        feeds: c.feeds.map((f) => ({
          symbol: Buffer.from(f.symbol).toString("utf8").replace(/\0+$/, ""),
          priceAccount: f.priceAccount.toBase58(),
          sigmaBps: f.sigmaBps,
          maxPublishDelay: f.maxPublishDelay.toString(),
        })),
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error(e);
  if (e?.logs) console.error(e.logs.join("\n"));
  process.exit(1);
});
