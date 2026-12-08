"use client";
import Link from "next/link";
import type { CallView } from "@crier/core";
import type { CallActivity } from "@/lib/landing";
import { callerName, callStatus } from "@/components/CallRow";
import { ArrowUpRight } from "@/components/ui";
import { initials, sparkPath, type Point } from "./data";

const pctOf = (p: number) => `${Math.round(p * 100)}%`;
const vol = (n: number) => Math.round(n).toLocaleString("en-US");

export function Trophy({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6" />
    </svg>
  );
}

/** Asset price over the last ~90 min with the call's target as a dashed line. */
export function Sparkline({ points, target, className = "" }: { points?: Point[]; target?: number; className?: string }) {
  const w = 160;
  const h = 44;
  const p = points ? sparkPath(points.slice(-90), w, h, target) : null;
  return (
    <svg viewBox={`-2 -6 ${w + 10} ${h + 12}`} className={className} aria-hidden preserveAspectRatio="none">
      {p?.targetY != null && (
        <>
          <line x1={0} x2={w} y1={p.targetY} y2={p.targetY} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <text x={w} y={p.targetY - 4} textAnchor="end" className="fill-current font-mono text-[7px] tracking-[0.12em] opacity-60">
            TARGET
          </text>
        </>
      )}
      {p ? (
        <>
          <path d={p.d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <circle cx={p.end.x} cy={p.end.y} r={3.4} className="fill-accent" />
        </>
      ) : (
        <line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" strokeOpacity={0.2} strokeDasharray="2 4" />
      )}
    </svg>
  );
}

/** Two-tone Back / Fade split with labels. */
export function OddsSplit({ yes, className = "" }: { yes: number; className?: string }) {
  return (
    <div className={className}>
      <div className="flex h-[7px] gap-1">
        <span className="bar rounded-full bg-accent" style={{ width: `${yes * 100}%` }} />
        <span className="bar rounded-full bg-fade" style={{ width: `${(1 - yes) * 100}%` }} />
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px] tracking-[0.12em] uppercase">
        <span>↑ Back {pctOf(yes)}</span>
        <span className="opacity-70">↓ Fade {pctOf(1 - yes)}</span>
      </div>
    </div>
  );
}

export function CallerBadge({ caller, rank, dark = false }: { caller: string; rank?: number; dark?: boolean }) {
  const name = callerName(caller);
  return (
    <span className="flex min-w-0 items-center gap-2 text-[15px]">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-ink">{initials(name)}</span>
      <Link href={`/u/${caller}`} className={`pointer-events-auto relative z-10 truncate font-semibold hover:underline ${dark ? "text-paper" : ""}`}>
        {name}
      </Link>
      {rank !== undefined && (
        <span className="hidden shrink-0 items-center gap-1 font-mono text-[11px] tracking-[0.12em] uppercase opacity-60 sm:flex">
          · <Trophy className="h-3.5 w-3.5" /> #{rank} season
        </span>
      )}
    </span>
  );
}

/**
 * One call on the landing board. The whole row links to the call; on hover it
 * fills with ink and Back / Fade buttons replace the arrow (always shown on phones).
 */
export function BoardRow({
  call,
  now,
  activity,
  thesis,
  rank,
  history,
}: {
  call: CallView;
  now: number;
  activity?: CallActivity;
  thesis?: string;
  rank?: number;
  history?: Point[];
}) {
  const live = call.phase === "live" && call.endTs > now;
  const done = call.phase === "resolved" || call.phase === "stale";
  const yes = call.yesPrice ?? call.initialPriceBps / 10_000;
  const left = Math.max(0, call.endTs - now);
  const span = Math.max(1, call.endTs - call.createdTs);
  const soon = live && left < 3600;
  const status = done ? (call.phase === "stale" ? "Stale" : "Settled") : callStatus(call, now);
  const href = `/c/${call.address}`;
  return (
    <li data-testid="call-row" className="row-fill board-row group relative my-1 rounded-2xl border-b border-rule last:border-b-0 hover:text-paper md:my-1.5">
      <Link href={href} aria-label={`${call.headline}: open the call`} className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-none" />
      <div
        className={`pointer-events-none relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 py-5 md:px-5 lg:grid-cols-[64px_minmax(0,1fr)_160px_190px_130px_176px] ${done ? "text-ink/55 group-hover:text-paper/70" : ""}`}
      >
        <span className="hidden font-mono text-[12px] leading-tight tracking-[0.12em] lg:block">
          <span className="flex items-center gap-1.5 font-bold">
            <span className={`h-2 w-2 rounded-full ${done ? "bg-muted" : "bg-accent"}`} aria-hidden /> {call.asset}
          </span>
          <span className="mt-1 block pl-3.5 opacity-60">/ USD</span>
        </span>

        <div className="min-w-0">
          <p className="display truncate text-[30px] sm:text-[38px] md:text-[42px]">{call.headline}</p>
          {thesis && <p className="mt-1.5 truncate font-serif text-[16px] italic opacity-75 md:text-[17px]">“{thesis}”</p>}
          <div className="mt-2.5 flex items-center gap-3">
            <CallerBadge caller={call.caller} rank={rank} />
            <span className="num shrink-0 text-[13px] opacity-70 lg:hidden" suppressHydrationWarning>
              {status}
            </span>
          </div>
        </div>

        <Sparkline points={history} target={call.target} className="hidden h-[52px] w-full lg:block" />

        <div className="col-span-2 lg:col-span-1">
          {done ? (
            <div className="font-mono text-[11px] tracking-[0.12em] uppercase">
              {call.phase === "stale" ? (
                <span>Stale · settled later</span>
              ) : (
                <span className={call.outcome === "yes" ? "text-accent" : "text-rust"}>{call.outcome === "yes" ? "↑ Back won" : "↓ Fade won"}</span>
              )}
              <p className="mt-2 normal-case tracking-normal opacity-70">Opened {pctOf(call.initialPriceBps / 10_000)} Back</p>
            </div>
          ) : (
            <OddsSplit yes={yes} />
          )}
        </div>

        <div className="hidden lg:block">
          <p className={`num text-[22px] font-bold tracking-[-0.03em] ${soon ? "text-accent" : ""}`} suppressHydrationWarning>
            {status}
          </p>
          <div className="mt-2 h-[3px] rounded-full bg-current/15">
            <span className={`bar block h-full rounded-full ${soon ? "bg-accent" : "bg-current"}`} style={{ width: `${live ? (left / span) * 100 : done ? 100 : 0}%` }} />
          </div>
          <p className="mt-2 font-mono text-[11px] tracking-[0.12em] uppercase opacity-60">Vol {activity ? vol(activity.volume) : "–"}</p>
        </div>

        <div
          className={`flex items-center justify-end gap-2 ${live ? "col-span-2 md:col-span-1 md:col-start-2 md:row-start-1 lg:col-start-auto lg:row-start-auto" : "col-start-2 row-start-1 lg:col-start-auto lg:row-start-auto"}`}
        >
          {live ? (
            <span className="relative flex w-full items-center justify-end md:w-[176px]">
              <span className="board-arrow absolute right-0 hidden h-12 w-12 place-items-center rounded-full border border-current md:grid">
                <ArrowUpRight className="h-5 w-5" />
              </span>
              <span className="grid w-full grid-cols-2 gap-2 text-center md:flex md:w-auto">
                <Link
                  href={`${href}?side=yes`}
                  className="board-act pointer-events-auto relative z-10 rounded-full bg-accent px-4 py-2.5 text-[15px] font-semibold whitespace-nowrap text-ink hover:bg-accent-deep"
                >
                  ↑ Back
                </Link>
                <Link
                  href={`${href}?side=no`}
                  className="board-act pointer-events-auto relative z-10 rounded-full bg-fade px-4 py-2.5 text-[15px] font-semibold whitespace-nowrap text-ink hover:brightness-95"
                >
                  ↓ Fade
                </Link>
              </span>
            </span>
          ) : (
            <span className="row-arrow grid h-12 w-12 place-items-center rounded-full border border-current">
              <ArrowUpRight className="h-5 w-5" />
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

export function BoardStat({ label, children, dot = false }: { label: string; children: React.ReactNode; dot?: boolean }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 font-mono text-[11px] tracking-[0.14em] text-muted uppercase">
        {dot && <span className="h-2 w-2 rounded-full bg-accent" aria-hidden />}
        {label}
      </p>
      <p className="display mt-1.5 text-[28px] tracking-[-0.05em] md:text-[32px]" suppressHydrationWarning>
        {children}
      </p>
    </div>
  );
}
