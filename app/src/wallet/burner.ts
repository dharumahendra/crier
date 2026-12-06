/**
 * Devnet burner wallet. Adapted from the pm-AMM burner kit
 * (github.com/sparkfun-labs/pm-amm, examples/burner-wallet/burner.ts, MIT):
 * a keypair in localStorage, funded by the pm-AMM faucet as a "player"
 * (1,000 mUSDC + 0.02 devnet SOL). Changes: Crier storage key, no PmAmmClient
 * (Crier builds its own instructions), fallback to Crier's /api/drip.
 *
 * DEVNET ONLY: the secret key lives in localStorage.
 */
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { MUSDC_MINT } from "@crier/core";
import bs58 from "bs58";

export const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
const STORAGE_KEY = "crier-burner";

export function loadOrCreateBurner(): Keypair {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(bs58.decode(saved));
    } catch {
      // corrupted entry: replace it
    }
  }
  const kp = Keypair.generate();
  localStorage.setItem(STORAGE_KEY, bs58.encode(kp.secretKey));
  return kp;
}

export function exportBurner(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function importBurner(secretBase58: string): Keypair {
  const kp = Keypair.fromSecretKey(bs58.decode(secretBase58.trim()));
  localStorage.setItem(STORAGE_KEY, bs58.encode(kp.secretKey));
  return kp;
}

export function resetBurner(): Keypair {
  localStorage.removeItem(STORAGE_KEY);
  return loadOrCreateBurner();
}

export interface Balances {
  sol: number;
  usdc: number;
}

export async function getBalances(connection: Connection, owner: PublicKey): Promise<Balances> {
  const ata = getAssociatedTokenAddressSync(MUSDC_MINT, owner);
  const [lamports, usdc] = await Promise.all([
    connection.getBalance(owner),
    connection
      .getTokenAccountBalance(ata)
      .then((b) => Number(b.value.uiAmount ?? 0))
      .catch(() => 0),
  ]);
  return { sol: lamports / LAMPORTS_PER_SOL, usdc };
}

/** Top up below these. A first trade needs ~0.004 SOL for two token accounts. */
export const LOW = { sol: 0.005, usdc: 10 };

export interface FundResult {
  /** Signatures of the transfers that were sent. */
  sent: string[];
  /** Readable reasons for anything that could not be funded. */
  problems: string[];
}

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

/**
 * mUSDC from the pm-AMM faucet, devnet SOL from Crier's drip (the faucet skips
 * SOL when its reserve is low). Never throws.
 */
export async function fundWallet(owner: PublicKey, balances: Balances | null, opts: { force?: boolean } = {}): Promise<FundResult> {
  const out: FundResult = { sent: [], problems: [] };
  const wallet = owner.toBase58();
  // A manual request always asks the faucet for mUSDC (it enforces its own hourly limit).
  const needUsdc = opts.force || !balances || balances.usdc < LOW.usdc;
  const needSol = !balances || balances.sol < LOW.sol;
  const jobs: Promise<void>[] = [];
  if (needUsdc)
    jobs.push(
      (async () => {
        const faucet = await postJson(FAUCET_URL, { wallet, role: "player" }).catch(() => null);
        if (faucet?.ok && faucet.json.signature) return void out.sent.push(faucet.json.signature);
        // The shared pm-AMM faucet has a global daily cap: fall back to Crier's own stock,
        // unless the wallet already holds mUSDC (a manual top-up only asks the faucet).
        const fallback = !balances || balances.usdc < LOW.usdc ? await postJson("/api/drip/usdc", { wallet }).catch(() => null) : null;
        if (fallback?.ok && fallback.json.signature) return void out.sent.push(fallback.json.signature);
        const why = faucet?.json.error ?? (faucet ? `unavailable (${faucet.status})` : "unreachable");
        out.problems.push(fallback?.json.error ? `Test mUSDC: ${fallback.json.error}` : `mUSDC faucet: ${why}`);
      })(),
    );
  if (needSol)
    jobs.push(
      postJson("/api/drip", { wallet })
        .then((r) => {
          if (r.ok && r.json.signature) out.sent.push(r.json.signature);
          else out.problems.push(r.json.error ?? `Test SOL is unavailable (${r.status}).`);
        })
        .catch(() => void out.problems.push("Test SOL is unreachable.")),
    );
  await Promise.all(jobs);
  return out;
}

/** Re-read balances until they change or ~20 s pass (confirmation without signature polling). */
export async function waitForBalances(connection: Connection, owner: PublicKey, before: Balances | null): Promise<Balances | null> {
  let last: Balances | null = before;
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    last = await getBalances(connection, owner).catch(() => last);
    if (last && (!before || last.sol !== before.sol || last.usdc !== before.usdc)) {
      // give the second transfer a moment to land too
      await new Promise((r) => setTimeout(r, 1500));
      return getBalances(connection, owner).catch(() => last);
    }
  }
  return last;
}
