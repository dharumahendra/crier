"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { sortFeed, type AssetSymbol, type CallView } from "@crier/core";
import { CallRow } from "@/components/CallRow";
import { useNow, useSnapshot } from "@/components/hooks";

type Filter = "all" | AssetSymbol;
const SOON_SECS = 3600;

function Section({ title, calls, children }: { title: string; calls: CallView[]; children: (c: CallView) => React.ReactNode }) {
  if (calls.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="px-4 text-sm font-semibold text-muted">{title}</h2>
      <ul className="mt-1 divide-y divide-rule/70">{calls.map(children)}</ul>
    </section>
  );
}

export default function Home() {
  const { data, error } = useSnapshot();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>("all");

  const groups = useMemo(() => {
    const calls = sortFeed((data?.calls ?? []).filter((c) => filter === "all" || c.asset === filter));
    return {
      soon: calls.filter((c) => c.phase === "live" && c.endTs - now <= SOON_SECS),
      live: calls.filter((c) => c.phase === "live" && c.endTs - now > SOON_SECS),
      settling: calls.filter((c) => c.phase === "resolvable" || c.phase === "voidable"),
      done: calls.filter((c) => c.phase === "resolved" || c.phase === "stale"),
    };
  }, [data, filter, now]);

  const row = (c: CallView) => <CallRow key={c.address} call={c} caller={data?.callers[c.caller]} now={now} />;
  const empty = data && Object.values(groups).every((g) => g.length === 0);

  return (
    <>
      <section className="pt-6 pb-2">
        <h1 className="font-display text-6xl font-black leading-[0.9] tracking-tight sm:text-7xl">
          Hear a price call?
          <br />
          Back it or fade it.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-ink-soft">
          Every call on Crier is its own market. Pyth settles it on-chain when time runs out, the caller earns 1% of
          the volume, and their record stays public.
        </p>
      </section>

      <div className="mt-6 flex gap-2 px-1" role="group" aria-label="Filter by asset">
        {(["all", "SOL", "BTC"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              filter === f ? "bg-ink text-paper" : "bg-white/70 text-ink-soft hover:bg-white"
            }`}
          >
            {f === "all" ? "All" : f}
          </button>
        ))}
      </div>

      {error && <p className="mt-6 px-4 text-fade-deep">{error}</p>}
      {!data && !error && <p className="mt-8 px-4 text-muted">Reading calls from devnet…</p>}
      {empty && (
        <p className="mt-8 px-4 text-ink-soft">
          No calls here yet.{" "}
          <Link href="/new" className="font-semibold text-back underline underline-offset-4">
            Make the first one
          </Link>
          .
        </p>
      )}

      <Section title="Ending within the hour" calls={groups.soon}>{row}</Section>
      <Section title="Open" calls={groups.live}>{row}</Section>
      <Section title="Settling" calls={groups.settling}>{row}</Section>
      <Section title="Settled" calls={groups.done}>{row}</Section>
    </>
  );
}
