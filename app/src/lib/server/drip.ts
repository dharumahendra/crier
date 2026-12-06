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

/**
 * Fallback mUSDC from the drip wallet's own stock, used only when the shared
 * pm-AMM faucet refuses (its global daily cap is shared by every team).
 */
export const USDC_DRIP = {
  amountRaw: 100_000_000, // 100 mUSDC: a 50 mUSDC call plus a few trades
  /** Only wallets below this (10 mUSDC, the app's LOW mark) get a drip. */
  maxBalanceRaw: 10_000_000,
  perWalletPerDay: 1,
  perIpPerHour: Number(process.env.USDC_DRIP_PER_IP_PER_HOUR ?? 3),
  dailyRaw: Number(process.env.USDC_DRIP_DAILY_RAW ?? 3_000_000_000),
};

export async function checkUsdcDrip(opts: {
  store: CounterStore;
  wallet: string;
  ip: string;
  walletUsdcRaw: number;
  stockRaw: number;
  now?: number;
}): Promise<DripDecision> {
  const { store, wallet, ip, walletUsdcRaw, stockRaw, now = Date.now() } = opts;
  const day = dayKey(now);
  const hour = Math.floor(now / 3_600_000);
  if (walletUsdcRaw >= USDC_DRIP.maxBalanceRaw)
    return { ok: false, status: 400, error: "This wallet already has test mUSDC." };
  if (stockRaw < USDC_DRIP.amountRaw)
    return { ok: false, status: 503, error: "Test mUSDC is used up for now. Try again in an hour." };
  if ((await store.get(`udrip:w:${wallet}:${day}`)) >= USDC_DRIP.perWalletPerDay)
    return { ok: false, status: 429, error: "This wallet already got test mUSDC today." };
  if ((await store.get(`udrip:ip:${ip}:${hour}`)) >= USDC_DRIP.perIpPerHour)
    return { ok: false, status: 429, error: "Too many requests from this network. Try again in an hour." };
  if ((await store.get(`udrip:day:${day}`)) + USDC_DRIP.amountRaw > USDC_DRIP.dailyRaw)
    return { ok: false, status: 503, error: "Today's test mUSDC budget is used up. Try again tomorrow." };
  await store.incr(`udrip:w:${wallet}:${day}`, 86_400);
  await store.incr(`udrip:ip:${ip}:${hour}`, 3600);
  await store.incr(`udrip:day:${day}`, 86_400, USDC_DRIP.amountRaw);
  return { ok: true };
}
