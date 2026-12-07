import bs58 from "bs58";
import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";

/**
 * Off-chain actions signed by a wallet (follow, takes, Telegram link): proves the
 * wallet owner asked for it without a transaction. Replay is stopped by the time
 * window here and a one-time nonce checked by the server.
 */
export const SIGNED_ACTION_WINDOW_SECS = 300;
const FUTURE_SKEW_SECS = 60;

export interface SignedAction {
  action: string;
  wallet: string;
  payload: unknown;
  /** Unix seconds when signed. */
  ts: number;
  nonce: string;
  /** base58 ed25519 signature over actionMessage(...). */
  signature: string;
}

/** JSON with object keys sorted at every level, so both sides hash the same bytes. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v ?? null);
}

async function sha256Hex(text: string): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The text the wallet shows and signs. */
export async function actionMessage(a: Omit<SignedAction, "signature">): Promise<string> {
  return [
    "Crier (Solana devnet)",
    `Action: ${a.action}`,
    `Wallet: ${a.wallet}`,
    `Payload: ${await sha256Hex(stableJson(a.payload))}`,
    `Time: ${a.ts}`,
    `Nonce: ${a.nonce}`,
    "No transaction, no fee.",
  ].join("\n");
}

export function signDetachedBase58(message: string, secretKey: Uint8Array): string {
  return bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), secretKey));
}

export type VerifyResult = { ok: true } | { ok: false; error: string };

export async function verifySignedAction(a: SignedAction, expectedAction: string, now = Math.floor(Date.now() / 1000)): Promise<VerifyResult> {
  if (!a || a.action !== expectedAction) return { ok: false, error: "Wrong action." };
  if (typeof a.nonce !== "string" || a.nonce.length < 1 || a.nonce.length > 64) return { ok: false, error: "Bad nonce." };
  if (!Number.isInteger(a.ts) || a.ts > now + FUTURE_SKEW_SECS) return { ok: false, error: "Bad time." };
  if (now - a.ts > SIGNED_ACTION_WINDOW_SECS) return { ok: false, error: "Signature expired. Try again." };
  let key: PublicKey;
  let sig: Uint8Array;
  try {
    key = new PublicKey(a.wallet);
    sig = bs58.decode(a.signature);
  } catch {
    return { ok: false, error: "Bad wallet or signature." };
  }
  if (sig.length !== 64) return { ok: false, error: "Bad signature." };
  const msg = new TextEncoder().encode(await actionMessage(a));
  return nacl.sign.detached.verify(msg, sig, key.toBytes()) ? { ok: true } : { ok: false, error: "Bad signature." };
}
