/** Public config (safe in the browser). Devnet only. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
/**
 * The browser's RPC: our /api/rpc proxy (keyed provider on the server, keyless
 * fallbacks) unless NEXT_PUBLIC_RPC_URL overrides it.
 */
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL ?? `${typeof window !== "undefined" ? window.location.origin : SITE_URL}/api/rpc`;
/** Account-change subscriptions only; every read and confirmation also works by HTTP polling. */
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "wss://api.devnet.solana.com";

if (/mainnet/i.test(RPC_URL) || /mainnet/i.test(WS_URL)) {
  throw new Error("Crier is devnet only: refusing a mainnet RPC URL.");
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

/** The keeper's address: its calls are labelled House. */
export const HOUSE_CALLER = process.env.NEXT_PUBLIC_HOUSE_CALLER ?? "6tvCZY9cmf8LcthyNegoi3LfTKF9TDL2Sn5TaMxaoT3b";

/** G2 (caller stake, copy-back vaults) needs the upgraded program; off until it is deployed. */
// Trimmed: a value piped in from a Windows shell arrives as "﻿1\r\n".
export const G2_ENABLED = (process.env.NEXT_PUBLIC_G2 ?? "").replace(/^﻿/, "").trim() === "1";
