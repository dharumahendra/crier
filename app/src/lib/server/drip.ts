import type { CounterStore } from "./limits";
import { dayKey } from "./limits";

/** Devnet SOL top-up for burners (the pm-AMM faucet only sends mUSDC when its SOL reserve is low). */
export const DRIP = {
  lamports: 10_000_000, // 0.01 SOL: fees + two token accounts
  /** Only wallets below this get a drip. */
  maxBalanceLamports: 5_000_000,
  perWalletPerDay: 1,
  perIpPerHour: Number(process.env.DRIP_PER_IP_PER_HOUR ?? 3),
  dailyLamports: Number(process.env.DRIP_DAILY_LAMPORTS ?? 1_500_000_000),
  /** Stop when the drip wallet falls below this. */
  floorLamports: 200_000_000,
};

export type DripDecision = { ok: true } | { ok: false; status: number; error: string };

/** Pure policy check; counters are only consumed when every rule passes. */
export async function checkDrip(opts: {
  store: CounterStore;
  wallet: string;
  ip: string;
  walletLamports: number;
  dripLamports: number;
  now?: number;
}): Promise<DripDecision> {
  const { store, wallet, ip, walletLamports, dripLamports, now = Date.now() } = opts;
  const day = dayKey(now);
  const hour = Math.floor(now / 3_600_000);
  if (walletLamports >= DRIP.maxBalanceLamports)
    return { ok: false, status: 400, error: "This wallet already has enough SOL for fees." };
  if (dripLamports - DRIP.lamports < DRIP.floorLamports)
    return { ok: false, status: 503, error: "Test SOL is used up for now. Try again later." };
  if ((await store.get(`drip:w:${wallet}:${day}`)) >= DRIP.perWalletPerDay)
    return { ok: false, status: 429, error: "This wallet already got test SOL today." };
  if ((await store.get(`drip:ip:${ip}:${hour}`)) >= DRIP.perIpPerHour)
    return { ok: false, status: 429, error: "Too many requests from this network. Try again in an hour." };
  if ((await store.get(`drip:day:${day}`)) + DRIP.lamports > DRIP.dailyLamports)
    return { ok: false, status: 503, error: "Today's test SOL budget is used up. Try again tomorrow." };
  await store.incr(`drip:w:${wallet}:${day}`, 86_400);
  await store.incr(`drip:ip:${ip}:${hour}`, 3600);
  await store.incr(`drip:day:${day}`, 86_400, DRIP.lamports);
  return { ok: true };
}
