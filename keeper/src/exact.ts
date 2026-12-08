/**
 * B4: settle a call that missed the sponsor-feed window (Open past the window,
 * or Stale) without any admin: post the first Pyth update at or after end_ts
 * through the Pyth Receiver with full Wormhole verification, then call
 * resolve_call_exact in the same batch. The program re-checks everything.
 */
import type { Connection, Keypair } from "@solana/web3.js";
import { buildResolveExactIx, type CallAccount, type Clients } from "@crier/core";
import { fetchFirstUpdateAfter } from "./exactPrice";

export async function resolveExact(p: {
  conn: Connection;
  clients: Clients;
  keeper: Keypair;
  call: CallAccount;
  apiKey: string;
  log: (evt: string, data?: Record<string, unknown>) => void;
  address: string;
}): Promise<"ok" | "no-update" | "failed"> {
  const feedHex = p.call.feedId.replace(/^0x/, "");
  const update = await fetchFirstUpdateAfter(feedHex, p.call.endTs, p.apiKey);
  if (!update) {
    p.log("exact_no_update", { call: p.address, endTs: p.call.endTs });
    return "no-update";
  }
  try {
    // Loaded only when needed: the Pyth SDK pulls its own web3.js/anchor stack.
    const { Wallet } = await import("@coral-xyz/anchor");
    const { PythSolanaReceiver } = await import("@pythnetwork/pyth-solana-receiver");
    const receiver = new PythSolanaReceiver({ connection: p.conn, wallet: new Wallet(p.keeper) });
    const builder = receiver.newTransactionBuilder({ closeUpdateAccounts: true });
    await builder.addPostPriceUpdates([update.data]);
    await builder.addPriceConsumerInstructions(async (getPriceUpdateAccount) => [
      {
        instruction: await buildResolveExactIx(p.clients, {
          call: p.call,
          resolver: p.keeper.publicKey,
          priceUpdate: getPriceUpdateAccount(`0x${feedHex}`),
        }),
        signers: [],
      },
    ]);
    const txs = await builder.buildVersionedTransactions({ computeUnitPriceMicroLamports: 50_000, tightComputeBudget: false });
    const sigs = await receiver.provider.sendAll(txs, { skipPreflight: false, commitment: "confirmed" });
    p.log("resolve_exact_ok", { call: p.address, publishTime: update.publishTime, sigs });
    return "ok";
  } catch (e) {
    p.log("resolve_exact_error", { call: p.address, error: String(e).slice(0, 500) });
    return "failed";
  }
}
