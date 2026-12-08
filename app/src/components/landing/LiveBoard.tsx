"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { AssetSymbol, CallView } from "@crier/core";
import type { SnapshotDto } from "@/lib/server/chain";
import type { LandingDto } from "@/lib/landing";
import { hms } from "@/components/format";
import { ArrowRight, Kicker } from "@/components/ui";
import { useFollowing } from "@/components/Follow";
import { rankCallers, seasonOf } from "@/lib/season";
import { BoardRow, BoardStat } from "./Board";
import { FollowingEmpty } from "./Additions";
import { MakeCall } from "./MakeCall";
import type { Point } from "./data";

type Filter = "all" | "following" | "SOL" | "BTC" | "soon" | "settled";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "SOL", label: "SOL" },
  { id: "BTC", label: "BTC" },
  { id: "soon", label: "Ending soon" },
  { id: "settled", label: "Settled" },
];
const SOON_SECS = 3600;
/** The landing shows a preview of this many rows; /live shows them all. */
const PREVIEW_ROWS = 6;

const whole = (n: number) => Math.round(n).toLocaleString("en-US");

/** Season standings for the board's rank badges and the "Following" empty state. */
export function useSeasonRanks(calls: CallView[], callers: SnapshotDto["callers"] | undefined, now: number) {
  const season = seasonOf(now);
  const seasonRows = useMemo(() => rankCallers(calls, seasonOf(now)), [calls, season.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const rankOf = useMemo(() => new Map(seasonRows.map((r, i) => [r.caller, i + 1])), [seasonRows]);
  const picks = useMemo(() => {
    const fromSeason = seasonRows.slice(0, 3).map((row, i) => ({ caller: row.caller, rank: i + 1, row }));
    if (fromSeason.length >= 3) return fromSeason;
    const seen = new Set(fromSeason.map((p) => p.caller));
    const extra = Object.values(callers ?? {})
      .filter((r) => !seen.has(r.caller))
      .sort((a, b) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0))
      .slice(0, 3 - fromSeason.length)
      .map((r) => ({ caller: r.caller, rank: null, row: null }));
    return [...fromSeason, ...extra];
  }, [seasonRows, callers]);
  return { season, seasonRows, rankOf, picks };
}

export interface LiveBoardProps {
  /** "preview": landing section (h2, first rows, See all → /live). "page": the /live page (h1, every row). */
  variant: "preview" | "page";
  data: SnapshotDto | null;
  error: string | null;
  now: number;
  /** Already sorted with sortFeed. */
  calls: CallView[];
  landing: LandingDto | null;
  history: Partial<Record<AssetSymbol, Point[]>>;
  rankOf: Map<string, number>;
  picks: ReturnType<typeof useSeasonRanks>["picks"];
}

/** The live calls board: stats, All/Following, asset and time filters, and the call rows. */
export function LiveBoard({ variant, data, error, now, calls, landing, history, rankOf, picks }: LiveBoardProps) {
  const page = variant === "page";
  const [filter, setFilter] = useState<Filter>("all");
  const { following: followed } = useFollowing();

  const live = useMemo(() => calls.filter((c) => c.phase === "live" && c.endTs > now), [calls, now]);
  const next = live.length ? live.reduce((a, b) => (b.endTs < a.endTs ? b : a)) : null;
  const board = useMemo(() => {
    const active = calls.filter((c) => c.phase !== "resolved" && c.phase !== "stale");
    const done = calls.filter((c) => c.phase === "resolved" || c.phase === "stale").sort((a, b) => b.endTs - a.endTs);
    const recent = page ? 12 : 4; // settled calls shown under the open ones
    switch (filter) {
      case "SOL":
      case "BTC":
        return [...active, ...done.slice(0, recent)].filter((c) => c.asset === filter);
      case "soon":
        return active.filter((c) => c.phase === "live" && c.endTs - now <= SOON_SECS);
      case "settled":
        return done;
      case "following":
        return [...active, ...done.slice(0, 20)].filter((c) => followed.has(c.caller));
      default:
        return [...active, ...done.slice(0, recent)];
    }
  }, [calls, filter, now, followed, page]);
  const shownRows = page ? board : board.slice(0, PREVIEW_ROWS);
  const inPlay = landing ? live.reduce((s, c) => s + (landing.perCall[c.address]?.volume ?? 0), 0) : null;
  const scope = filter === "following" ? "following" : "all";
  const Title = page ? "h1" : "h2";

  return (
    <section id="live"className={`wrap scroll-mt-24 ${page ? "pt-12 pb-20 md:pt-16 md:pb-28" : "py-20 md:py-28"}`}>
      <Kicker n={page ? undefined : "03"}>On the board right now</Kicker>
      <div className="mt-4 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <Title className="display text-[64px] md:text-[112px] lg:text-[128px]">Live calls</Title>
        <div role="tablist" aria-label="Whose calls" className="flex rounded-full bg-paper-deep p-1 md:mb-4">
          {(
            [
              ["all", "All"],
              ["following", `Following · ${followed.size}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={scope === id}
              onClick={() => setFilter(id)}
              className={`press min-h-12 flex-1 rounded-full px-6 text-[16px] font-semibold whitespace-nowrap md:flex-none ${scope === id ? "bg-ink text-paper" : "hover:bg-ink/5"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex gap-8 md:gap-12">
          <BoardStat label="Open calls" dot>
            {data ? live.length : "…"}
          </BoardStat>
          <BoardStat label="In play">{inPlay === null ? "…" : `${whole(inPlay)} mUSDC`}</BoardStat>
          <BoardStat label="Next settle">
            <span className="text-accent">{next ? hms(next.endTs, now) : "—"}</span>
          </BoardStat>
        </div>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0" role="group" aria-label="Filter calls">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(filter === f.id ? "all" : f.id)}
              className={`press shrink-0 rounded-full border px-5 py-2.5 text-[15px] ${
                filter === f.id ? "border-ink bg-ink text-paper" : "border-ink/30 hover:border-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-8 text-rust">{error}</p>}
      {!data && !error && <p className="mt-10 font-mono text-[14px] text-muted">Reading calls from devnet…</p>}
      {data && board.length === 0 && filter === "following" && (
        <FollowingEmpty picks={picks} calls={calls} callers={data.callers} following={followed.size} />
      )}
      {data && board.length === 0 && filter !== "following" && (
        <p className="mt-10 text-[18px] text-ink-soft">
          Nothing here right now.{" "}
          <Link href="/new" className="font-semibold text-ink underline underline-offset-4">
            Make a call
          </Link>{" "}
          and it shows up on this board.
        </p>
      )}
      <ul className="mt-10 border-t border-rule">
        {shownRows.map((c) => (
          <BoardRow
            key={c.address}
            call={c}
            now={now}
            activity={landing?.perCall[c.address]}
            thesis={landing?.thesis[c.address]}
            rank={rankOf.get(c.caller)}
            history={c.asset ? history[c.asset] : undefined}
          />
        ))}
      </ul>
      <div className="mt-10 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <p className="font-mono text-[11px] tracking-[0.14em] text-muted uppercase" suppressHydrationWarning>
          Showing {shownRows.length} of {board.length} {filter === "settled" ? "settled" : "calls"}
          {data && <> · updated {Math.max(0, now - data.now)}s ago</>}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {!page && board.length > shownRows.length && (
            <Link
              href="/live"
              className="press inline-flex items-center gap-2 rounded-full border border-ink px-6 py-3 text-[15px] font-semibold hover:bg-ink hover:text-paper"
            >
              See all {board.length} <ArrowRight className="h-4 w-4" />
            </Link>
          )}
          <MakeCall />
        </div>
      </div>
    </section>
  );
}
