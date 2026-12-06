import { Connection } from "@solana/web3.js";
import { createClients, type Clients } from "@crier/core";
import { RPC_URL, WS_URL } from "./env";

let cached: Clients | null = null;

/** Read-only Crier + pm-AMM clients (coders, PDAs, builders). */
export function getClients(): Clients {
  if (!cached) cached = createClients(new Connection(RPC_URL, { commitment: "confirmed", wsEndpoint: WS_URL }));
  return cached;
}
