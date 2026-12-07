"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CallView } from "@crier/core";
import { orderRungs } from "@/lib/ladder";
import { usd } from "./format";

/** D3: the other rungs of this call's ladder with their Back price. */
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
  return (
    <nav aria-label="Ladder" className="mt-6" data-testid="ladder-strip">
      <p className="kicker">Part of a ladder · same expiry, stepped targets</p>
      <ol className="mt-3 flex flex-wrap gap-2">
        {rungs.map((r) => {
          const here = r.address === call.address;
          const back = r.phase === "live" && r.yesPrice !== null ? `${Math.round(r.yesPrice * 100)}¢` : r.phase === "resolved" ? r.outcome.toUpperCase() : "–";
          return (
            <li key={r.address}>
              <Link
                href={`/c/${r.address}`}
                aria-current={here ? "page" : undefined}
                className={`press flex items-baseline gap-2 rounded-2xl px-4 py-2.5 ${here ? "bg-ink text-paper" : "border border-ink/20 hover:border-ink"}`}
              >
                <span className="num text-[16px] font-semibold">
                  {r.direction === "above" ? ">" : "<"} {usd(r.target)}
                </span>
                <span className={`num text-[13px] ${here ? "text-accent" : "text-muted"}`}>Back {back}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
