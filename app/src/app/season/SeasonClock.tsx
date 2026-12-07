"use client";
import { useNow } from "@/components/hooks";

export function SeasonClock({ end }: { end: number }) {
  const now = useNow();
  const s = Math.max(0, end - now);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    <p className="num mt-1 text-[32px] font-bold" data-testid="season-clock" suppressHydrationWarning>
      {d}d {p(h)}:{p(m)}:{p(sec)}
    </p>
  );
}
