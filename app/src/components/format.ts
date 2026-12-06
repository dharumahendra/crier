export function timeLeft(endTs: number, now: number): string {
  const s = endTs - now;
  if (s <= 0) return "ended";
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h left`;
  if (h > 0) return `${h}h ${m}m left`;
  if (m > 0) return `${m}m ${s % 60}s left`;
  return `${s}s left`;
}

/** "Fri 16:00" in the viewer's time zone, with the zone name. */
export function deadline(endTs: number): string {
  return new Date(endTs * 1000).toLocaleString(undefined, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function usd(n: number, digits?: number): string {
  const d = digits ?? (n >= 1000 ? 0 : 2);
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
}

export const mUsdc = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} mUSDC`;

export const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export function record(won: number, lost: number) {
  return `${won}–${lost}`;
}
