"use client";
import { useNow } from "@/components/hooks";

const parts = (s: number) => ({ d: Math.floor(s / 86_400), h: Math.floor((s % 86_400) / 3600), m: Math.floor((s % 3600) / 60) });
const p2 = (n: number) => String(n).padStart(2, "0");

/** Digit flips (y −100%→0, 300ms) when it changes; keyed by value so React remounts it. */
function Flip({ v }: { v: string }) {
  return (
    <span className="inline-block overflow-hidden pt-[0.12em] pb-[0.04em] leading-none">
      <span key={v} className="flip">
        {v}
      </span>
    </span>
  );
}

/** "4 d 12 h 08 m" for the Ends-in card (desktop) or "4d 12h 08m" inline (phones). */
export function SeasonClock({ end, inline = false }: { end: number; inline?: boolean }) {
  const now = useNow();
  const { d, h, m } = parts(Math.max(0, end - now));
  if (inline)
    return (
      <span className="display text-[26px] whitespace-nowrap tracking-[-0.04em]" data-testid="season-clock" suppressHydrationWarning>
        {d}d {p2(h)}h {p2(m)}m
      </span>
    );
  const unit = "ml-0.5 mr-4 font-mono text-[13px] tracking-normal text-accent";
  return (
    <p className="display mt-3 flex items-baseline text-[52px] leading-none tracking-[-0.04em]" data-testid="season-clock" suppressHydrationWarning>
      <Flip v={String(d)} />
      <span className={unit}>d</span>
      <Flip v={p2(h)} />
      <span className={unit}>h</span>
      <Flip v={p2(m)} />
      <span className={unit}>m</span>
    </p>
  );
}
