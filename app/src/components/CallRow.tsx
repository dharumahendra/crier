import Link from "next/link";
import type { CallView, CallerRecord } from "@crier/core";
import { hms, pct, shortAddr } from "./format";
import { ArrowUpRight } from "./ui";
import { HOUSE_CALLER } from "@/lib/env";

export const callerName = (address: string) => (address === HOUSE_CALLER ? "House" : shortAddr(address));

/** "02:41:09", "Settling", "Settled · NO", "Stale". */
export function callStatus(call: CallView, now: number): string {
  if (call.phase === "live" && call.endTs > now) return hms(call.endTs, now);
  if (call.phase === "live" || call.phase === "resolvable") return "Settling";
  if (call.phase === "resolved") return `Settled · ${call.outcome.toUpperCase()}`;
  return "Stale";
}

/** One call on the board. Hovering fills the row with ink from the centre. */
export function CallRow({ call, now }: { call: CallView; caller?: CallerRecord; now: number }) {
  const odds = call.yesPrice !== null && call.phase === "live" ? `${pct(call.yesPrice)} YES` : "—";
  const status = callStatus(call, now);
  return (
    <li className="border-b border-rule">
      <Link
        href={`/c/${call.address}`}
        data-testid="call-row"
        className="row-fill group my-1 grid grid-cols-[1fr_auto] items-center gap-x-4 py-4 transition-colors hover:text-paper md:my-1.5 md:grid-cols-[72px_minmax(0,1fr)_170px_150px_110px_32px] md:px-5 md:py-5"
      >
        <span className="hidden font-mono text-[14px] font-bold text-muted group-hover:text-accent md:block">{call.asset}</span>
        <span className="min-w-0">
          <span className="display block truncate text-[28px] sm:text-[40px] md:text-[48px]">{call.headline}</span>
          <span className="mt-1 block font-mono text-[12px] text-muted group-hover:text-paper/70 md:hidden" suppressHydrationWarning>
            {callerName(call.caller)} · {status} · {odds}
          </span>
        </span>
        <span className="hidden truncate text-[17px] text-muted group-hover:text-paper/75 md:block">{callerName(call.caller)}</span>
        <span className="num hidden text-[17px] md:block" suppressHydrationWarning>
          {status}
        </span>
        <span className="num hidden text-right text-[17px] font-bold md:block">{odds}</span>
        <ArrowUpRight className="row-arrow h-6 w-6 justify-self-end group-hover:text-accent" />
      </Link>
    </li>
  );
}
