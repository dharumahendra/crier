"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CallView } from "@crier/core";
import { orderRungs } from "@/lib/ladder";
import { usd } from "./format";
import { Icon } from "./ui";

const pays = (r: CallView) =>
  r.phase === "live" && r.yesPrice !== null && r.yesPrice > 0
    ? `Back pays ${(1 / r.yesPrice).toFixed(1)}×`
    : r.phase === "resolved"
      ? `Settled ${r.outcome.toUpperCase()}`
      : "Closed";

/** D3: the other rungs of this call's ladder (page 02 v2: one bordered row, current rung in ink). */
export function LadderStrip({ call, calls }: { call: CallView; calls: CallView[] }) {
  const [members, setMembers] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`/api/ladder?call=${call.address}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => live && setMembers(j.calls ?? []))
        .catch(() => {});
    void load();
    const t = setTimeout(load, 8_000); // a ladder is linked a moment after its calls confirm
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [call.address]);

  const byAddr = new Map(calls.map((c) => [c.address, c]));
  const rungs = orderRungs(members.map((a) => (a === call.address ? call : byAddr.get(a))).filter((c): c is CallView => !!c));
  if (rungs.length < 2) return null;
  const step = Math.abs(((rungs[1].target - rungs[0].target) / rungs[0].target) * 100);
  return (
    <nav aria-label="Ladder" className="mt-8" data-testid="ladder-strip">
      <p className="font-mono text-[12px] tracking-[0.14em] text-muted uppercase">
        Ladder · {rungs.length} rungs · step {step.toFixed(step < 1 ? 1 : 0)}%
      </p>
      <ol className="no-scrollbar mt-3 flex overflow-x-auto rounded-2xl border-2 border-ink">
        {rungs.map((r, i) => {
          const here = r.address === call.address;
          return (
            <li key={r.address} className={`min-w-[200px] flex-1 ${i > 0 ? "border-l-2 border-ink" : ""}`}>
              <Link
                href={`/c/${r.address}`}
                aria-current={here ? "page" : undefined}
                className={`flex h-full items-center gap-3 px-4 py-3.5 ${here ? "bg-ink text-paper" : "hover:bg-paper-deep"}`}
              >
                <span className={`display text-[24px] ${here ? "text-accent" : ""}`}>
                  <span className="sr-only">{r.direction === "above" ? "above " : "below "}</span>
                  {usd(r.target)}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className={`block font-mono text-[10px] tracking-[0.14em] uppercase ${here ? "text-accent" : "text-muted"}`}>
                    {here ? "You are here" : `Rung ${i + 1}`}
                  </span>
                  <span className="block text-[14px] whitespace-nowrap">{pays(r)}</span>
                </span>
                {!here && <Icon name="chevronRight" className="ml-auto h-4 w-4 shrink-0" />}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
