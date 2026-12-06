/** Offset (ms) of a time zone from UTC at a given instant, e.g. -5h for New York in December. */
function tzOffsetMs(at: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - at.getTime();
}

/** Next 16:00 America/New_York (US market close) at least `minAheadSecs` from now, in unix seconds. */
export function nextNyClose(nowSecs: number, minAheadSecs = 16 * 60): number {
  const now = new Date(nowSecs * 1000);
  for (let addDays = 0; addDays < 3; addDays++) {
    const probe = new Date(now.getTime() + addDays * 86_400_000);
    const off = tzOffsetMs(probe, "America/New_York");
    const ny = new Date(probe.getTime() + off);
    const candidate = Date.UTC(ny.getUTCFullYear(), ny.getUTCMonth(), ny.getUTCDate(), 16, 0, 0) - off;
    const secs = Math.floor(candidate / 1000);
    if (secs - nowSecs >= minAheadSecs) return secs;
  }
  return nowSecs + 86_400;
}

export type ExpiryPreset = "1h" | "4h" | "close" | "custom";

export function presetEnd(preset: Exclude<ExpiryPreset, "custom">, nowSecs: number): number {
  if (preset === "1h") return nowSecs + 3600;
  if (preset === "4h") return nowSecs + 4 * 3600;
  return nextNyClose(nowSecs);
}

/** Value for <input type="datetime-local"> in the viewer's zone. */
export function toLocalInput(secs: number): string {
  const d = new Date(secs * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
