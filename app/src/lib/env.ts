/** Public config (safe in the browser). Devnet only. */
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

if (/mainnet/i.test(RPC_URL)) {
  throw new Error("Crier is devnet only: refusing a mainnet RPC URL.");
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

/** The keeper's address: its calls are labelled House. */
export const HOUSE_CALLER = process.env.NEXT_PUBLIC_HOUSE_CALLER ?? "6tvCZY9cmf8LcthyNegoi3LfTKF9TDL2Sn5TaMxaoT3b";
