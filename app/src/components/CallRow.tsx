import Link from "next/link";
import type { CallView, CallerRecord } from "@crier/core";
import { OddsBar } from "./OddsBar";
import { deadline, record, shortAddr, timeLeft, usd } from "./format";
import { HOUSE_CALLER } from "@/lib/env";

export function Outcome({ call }: { call: CallView }) {
  if (call.phase === "resolved") {
    const won = call.outcome === "yes";
    return (
      <p className="text-sm">
        <span className={`font-semibold ${won ? "text-back" : "text-fade"}`}>{won ? "Call hit" : "Call missed"}</span>
        {call.resolvedPrice !== null && <span className="text-muted"> at {usd(call.resolvedPrice)}</span>}
        {call.adminResolved && <span className="text-muted"> (resolved by admin after the price window was missed)</span>}
      </p>
    );
  }
  if (call.phase === "resolvable") return <p className="text-sm font-semibold text-brass-deep">Ended, settling from Pyth</p>;
  if (call.phase === "voidable" || call.phase === "stale")
    return <p className="text-sm text-muted">No Pyth price in the window; awaiting admin settlement</p>;
  return null;
}

export function CallRow({ call, caller, now }: { call: CallView; caller?: CallerRecord; now: number }) {
  return (
    <li>
      <Link
        href={`/c/${call.address}`}
        className="block rounded-2xl px-4 py-4 transition-colors hover:bg-white/70"
        data-testid="call-row"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-3xl font-extrabold leading-none tracking-tight sm:text-4xl">{call.headline}</h3>
          <span className="shrink-0 text-sm text-muted">{call.phase === "live" ? timeLeft(call.endTs, now) : deadline(call.endTs)}</span>
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          At {deadline(call.endTs)}, called by{" "}
          <span className="font-medium text-ink">{call.caller === HOUSE_CALLER ? "Crier house" : shortAddr(call.caller)}</span>
          {caller && caller.callsWon + caller.callsLost > 0 && (
            <span className="text-muted"> ({record(caller.callsWon, caller.callsLost)})</span>
          )}
        </p>
        <div className="mt-3">
          {call.yesPrice !== null ? <OddsBar yes={call.yesPrice} size="sm" /> : <Outcome call={call} />}
        </div>
      </Link>
    </li>
  );
}
