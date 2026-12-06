import "server-only";
import { Keypair } from "@solana/web3.js";

/** Server-held devnet keypairs from env (JSON byte array). Never sent to the client. */
export function serverKeypair(name: "RELAYER_SECRET_KEY" | "KEEPER_SECRET_KEY" | "DRIP_SECRET_KEY"): Keypair | null {
  const raw = process.env[name];
  if (!raw) return null;
  try {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
  } catch {
    throw new Error(`${name} is not a JSON byte array`);
  }
}
