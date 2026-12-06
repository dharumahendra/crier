/**
 * mUSDC stock refill: the shared pm-AMM devnet faucet allows one claim per wallet
 * per hour (1,000 mUSDC) and has a global daily cap shared by every team. The keeper
 * claims for Crier's own wallets every hour, so the app's drip wallet keeps a stock
 * to hand out when the faucet refuses new users. Only public keys are needed.
 *
 * Env: FAUCET_REFILL = comma list of wallets (default: drip wallet + keeper).
 */
export const FAUCET_URL = process.env.FAUCET_URL ?? "https://pm-amm-devnet.vercel.app/api/faucet";
export const REFILL_MS = 61 * 60_000; // just over the faucet's 1 claim / wallet / hour
export const DRIP_WALLET = "7JZeeDBS6KhVVXvqYgGwq96MhkWADhZ52GkogU3WQN3E";

export function refillWallets(env: string | undefined, keeper: string): string[] {
  const list = env === undefined ? [DRIP_WALLET, keeper] : env.split(",");
  return [...new Set(list.map((s) => s.trim()).filter(Boolean))];
}

export type ClaimResult = { wallet: string; ok: boolean; status: number; detail: string };

export async function claimAll(
  wallets: string[],
  post: (wallet: string) => Promise<{ status: number; body: Record<string, unknown> }>,
): Promise<ClaimResult[]> {
  const out: ClaimResult[] = [];
  for (const wallet of wallets) {
    try {
      const r = await post(wallet);
      const ok = r.status === 200 && typeof r.body.signature === "string";
      out.push({ wallet, ok, status: r.status, detail: String(ok ? r.body.signature : (r.body.error ?? "")).slice(0, 160) });
    } catch (e) {
      out.push({ wallet, ok: false, status: 0, detail: String(e).slice(0, 160) });
    }
  }
  return out;
}

export async function postFaucet(wallet: string) {
  const res = await fetch(FAUCET_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  return { status: res.status, body: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}
