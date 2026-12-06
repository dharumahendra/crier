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

/** Countdown "02:41:09"; past a day "3d 04:10". */
export function hms(endTs: number, now: number): string {
  const s = Math.max(0, endTs - now);
  const p = (n: number) => String(n).padStart(2, "0");
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${p(h)}:${p(m)}` : `${p(h)}:${p(m)}:${p(s % 60)}`;
}

/** "Dec 8, 16:00 ET": calls settle on New York time, the market's own clock. */
export function etDeadline(endTs: number): string {
  const d = new Date(endTs * 1000);
  const date = d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
  const time = d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${date}, ${time} ET`;
}

/** "41s ago", "12m ago", "3h ago", "2d ago". */
export function ago(ts: number, now: number): string {
  const s = Math.max(0, now - ts);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

/** Compact money: $212k, $2.1k, $84.20. */
export function compactUsd(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1000)}k`;
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${n.toFixed(n >= 100 ? 0 : 2)}`;
}

export function record(won: number, lost: number) {
  return `${won}–${lost}`;
}
