/**
 * B3: name the keeper wallet that may run copy_execute (besides each vault's follower).
 * B8: optionally switch resolution to the exact first-price proof only.
 *
 *   CRIER_KEYPAIR=<admin keypair> pnpm tsx set-keeper.ts <keeper pubkey> [--exact-only true|false]
 *
 * Prints the config before and after. Devnet only (scripts/lib/env refuses mainnet).
 */
import { PublicKey } from "@solana/web3.js";
import { configPda, fetchConfig } from "@crier/core";
import { explorerTx, setup } from "./lib/env";

async function main() {
  const arg = process.argv[2];
  if (!arg) throw new Error("Usage: set-keeper.ts <keeper pubkey>");
  const keeper = new PublicKey(arg);
  const { connection, wallet, program } = setup();
  const before = await fetchConfig(connection);
  console.log("admin ", before.admin.toBase58(), before.admin.equals(wallet.publicKey) ? "(you)" : "(NOT you)");
  console.log("keeper before", before.keeper.toBase58());
  const accounts = { admin: wallet.publicKey, config: configPda() };
  if (!before.keeper.equals(keeper)) {
    const sig = await program.methods.setKeeper(keeper).accountsPartial(accounts).rpc();
    console.log("set_keeper", explorerTx(sig));
  }
  const flag = process.argv.indexOf("--exact-only");
  if (flag > 0) {
    const sig = await program.methods.setExactOnly(process.argv[flag + 1] === "true").accountsPartial(accounts).rpc();
    console.log("set_exact_only", explorerTx(sig));
  }
  const after = await fetchConfig(connection);
  console.log("keeper after ", after.keeper.toBase58(), " exact_only", after.exactOnly);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
