/**
 * B3: name the keeper wallet that may run copy_execute (besides each vault's follower).
 *
 *   CRIER_KEYPAIR=<admin keypair> pnpm tsx set-keeper.ts <keeper pubkey>
 *
 * Prints the config's keeper before and after. Devnet only (scripts/lib/env refuses mainnet).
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
  const sig = await program.methods.setKeeper(keeper).accountsPartial({ admin: wallet.publicKey, config: configPda() }).rpc();
  console.log("set_keeper", explorerTx(sig));
  console.log("keeper after ", (await fetchConfig(connection)).keeper.toBase58());
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
