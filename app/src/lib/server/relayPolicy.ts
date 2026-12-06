import { dayKey, type CounterStore } from "./limits";

export const RELAY = {
  perWalletPerHour: 5,
  perIpPerHour: 20,
  dailyCalls: Number(process.env.RELAYER_DAILY_CALLS ?? 60),
  // One call costs the relayer ~0.03 SOL of rent; keep a few calls of headroom.
  floorLamports: Number(process.env.RELAYER_FLOOR_LAMPORTS ?? 150_000_000),
};

export type RelayDecision = { ok: true; commit(): Promise<void> } | { ok: false; status: number; error: string };

/** Check limits without consuming them; call commit() only after the tx is sent. */
export async function checkRelay(opts: {
  store: CounterStore;
  caller: string;
  ip: string;
  relayerLamports: number;
  now?: number;
}): Promise<RelayDecision> {
  const { store, caller, ip, relayerLamports, now = Date.now() } = opts;
  const hour = Math.floor(now / 3_600_000);
  const day = dayKey(now);
  const kWallet = `relay:w:${caller}:${hour}`;
  const kIp = `relay:ip:${ip}:${hour}`;
  const kDay = `relay:day:${day}`;
  if (relayerLamports < RELAY.floorLamports)
    return { ok: false, status: 503, error: "New calls are paused while the relayer is topped up. Try again later." };
  if ((await store.get(kWallet)) >= RELAY.perWalletPerHour)
    return { ok: false, status: 429, error: "You can make 5 calls per hour. Try again later." };
  if ((await store.get(kIp)) >= RELAY.perIpPerHour)
    return { ok: false, status: 429, error: "Too many calls from this network this hour." };
  if ((await store.get(kDay)) >= RELAY.dailyCalls)
    return { ok: false, status: 503, error: "Today's free call budget is used up. Try again tomorrow." };
  return {
    ok: true,
    async commit() {
      await store.incr(kWallet, 3600);
      await store.incr(kIp, 3600);
      await store.incr(kDay, 86_400);
    },
  };
}
