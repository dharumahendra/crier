"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { callerScore, MIN_SETTLED_FOR_SCORE, type CallView, type CallerRecord, type CallerScore } from "@crier/core";
import { CONTRARIAN_HELP, EDGE_HELP, fmtEdge, fmtHit } from "@/components/Score";
import { FollowButton, useFollowing } from "@/components/Follow";
import { useCopying } from "@/components/landing/Additions";
import { Dots } from "@/components/kit";
import { shortAddr } from "@/components/format";
import { Icon } from "@/components/ui";
import { HOUSE_CALLER } from "@/lib/env";

export const SORTS = {
  calls: "Calls",
  hit: "Hit rate",
  edge: "Edge",
  contrarian: "Contrarian",
} as const;
export type Sort = keyof typeof SORTS;

type Asset = "all" | "SOL" | "BTC";
type Window = "7d" | "30d" | "all";
const WINDOWS: Record<Window, number> = { "7d": 7 * 86_400, "30d": 30 * 86_400, all: Infinity };
const TOP = 10;
const LAST = 8;

interface Row {
  caller: string;
  name: string;
  calls: number;
  open: number;
  score: CallerScore;
}

const nameOf = (c: string) => (c === HOUSE_CALLER ? "Crier house" : shortAddr(c));
const pill = (on: boolean) =>
  `press min-h-11 shrink-0 rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap ${on ? "border-paper bg-paper text-ink" : "border-white/20 hover:border-paper"}`;

function ranked(rows: Row[], sort: Sort) {
  const nul = (v: number | null) => (v === null ? -Infinity : v);
  const tie = (a: Row, b: Row) => b.score.won - a.score.won || b.calls - a.calls;
  return [...rows].sort((a, b) => {
    if (sort === "calls") return b.calls - a.calls || tie(a, b);
    if (sort === "edge") return nul(b.score.edgePts) - nul(a.score.edgePts) || tie(a, b);
    if (sort === "contrarian") return b.score.contrarian - a.score.contrarian || tie(a, b);
    return nul(b.score.hitRate) - nul(a.score.hitRate) || tie(a, b);
  });
}

/** Page 08: who's been right, filterable by asset and window. */
export function CallersBoard({
  calls,
  callers,
  fans,
  sort: initial,
  now,
}: {
  calls: CallView[];
  callers: Record<string, CallerRecord>;
  fans: Record<string, number>;
  sort: Sort;
  now: number;
}) {
  const router = useRouter();
  // Read the sort from the URL so a header click re-sorts at once, before the server round trip.
  const param = useSearchParams().get("sort");
  const sort: Sort = param && param in SORTS ? (param as Sort) : param === null ? "hit" : initial;
  const [asset, setAsset] = useState<Asset>("all");
  const [win, setWin] = useState<Window>("all");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { me } = useFollowing();
  const copying = useCopying();

  const rows = useMemo(() => {
    const since = now - WINDOWS[win];
    const scope = calls.filter((c) => (asset === "all" || c.asset === asset) && c.endTs >= since);
    const by = new Map<string, CallView[]>();
    for (const c of scope) by.set(c.caller, [...(by.get(c.caller) ?? []), c]);
    const list: Row[] = [...by.entries()].map(([caller, mine]) => ({
      caller,
      name: nameOf(caller),
      calls: mine.length,
      open: mine.filter((c) => c.phase !== "resolved" && c.phase !== "stale").length,
      score: callerScore(caller, scope),
    }));
    return ranked(list, sort);
  }, [calls, asset, win, sort, now]);

  const myIndex = me ? rows.findIndex((r) => r.caller === me) : -1;
  const shown = all ? rows : rows.slice(0, TOP);
  const hiddenMine = myIndex >= shown.length;
  const mine = myIndex >= 0 ? rows[myIndex] : null;

  const head = (key: Sort, help?: string) => (
    <Link
      href={key === "hit" ? "/callers" : `/callers?sort=${key}`}
      title={help}
      scroll={false}
      className={`inline-flex items-center gap-1 underline-offset-[6px] hover:text-paper ${sort === key ? "font-bold text-paper underline decoration-accent decoration-[2px]" : ""}`}
    >
      {SORTS[key]}
      <span aria-hidden className={sort === key ? "text-accent" : ""}>
        {sort === key ? "↓" : "⇅"}
      </span>
    </Link>
  );
  const grid = "grid grid-cols-[28px_minmax(0,1fr)_auto_32px] items-center gap-x-3 md:grid-cols-[48px_minmax(0,1fr)_72px_88px_96px_96px_120px_150px] md:gap-x-4";

  return (
    <div className="wrap pt-10 pb-28 md:pt-16 md:pb-24">
      <p className="hidden font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase sm:block">
        {Object.keys(callers).length} callers · score needs ≥{MIN_SETTLED_FOR_SCORE} settled
      </p>
      <div className="mt-3 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="display text-[44px] md:text-[96px]">Who’s been right.</h1>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0 lg:mb-3">
          {(
            [
              ["all", "All assets"],
              ["SOL", "SOL"],
              ["BTC", "BTC"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={asset === id} onClick={() => setAsset(id)} className={pill(asset === id)}>
              {id === "all" ? (
                <>
                  <span className="sm:hidden">All</span>
                  <span className="hidden sm:inline">{label}</span>
                </>
              ) : (
                label
              )}
            </button>
          ))}
          <span className="w-2 shrink-0" aria-hidden />
          {(
            [
              ["7d", "7d"],
              ["30d", "30d"],
              ["all", "All time"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={win === id} onClick={() => setWin(id)} className={pill(win === id)}>
              {label}
            </button>
          ))}
          <label className="relative shrink-0 md:hidden">
            <span className="sr-only">Sort by</span>
            <select
              value={sort}
              onChange={(e) => router.push(e.target.value === "hit" ? "/callers" : `/callers?sort=${e.target.value}`, { scroll: false })}
              className="min-h-11 appearance-none rounded-full border border-white/20 bg-ink py-2 pr-9 pl-4 text-[15px] font-semibold text-paper"
            >
              {(Object.keys(SORTS) as Sort[]).map((k) => (
                <option key={k} value={k}>
                  Sort: {SORTS[k]}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2" />
          </label>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mt-12 text-[17px] text-paper/70">
          No calls in this view yet.{" "}
          <Link href="/new" className="font-semibold text-paper underline underline-offset-4">
            Make the first one
          </Link>
          .
        </p>
      ) : (
        <div className="mt-8 border-t-2 border-paper md:mt-10" data-testid="leaderboard">
          <div className={`${grid} hidden border-b border-white/20 py-3 font-mono text-[11px] tracking-[0.12em] text-paper/55 uppercase md:grid`}>
            <span>#</span>
            <span>Caller</span>
            <span>{head("calls")}</span>
            <span>{head("hit")}</span>
            <span>{head("edge", EDGE_HELP)}</span>
            <span>{head("contrarian", CONTRARIAN_HELP)}</span>
            <span>Last {LAST}</span>
            <span />
          </div>
          <ul>
            {shown.map((r, i) => (
              <CallerLine
                key={r.caller}
                row={r}
                rank={i + 1}
                grid={grid}
                you={r.caller === me}
                copying={copying.has(r.caller)}
                fans={fans[r.caller] ?? 0}
                open={open === r.caller}
                onToggle={() => setOpen(open === r.caller ? null : r.caller)}
              />
            ))}
          </ul>
          {rows.length > shown.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="block w-full border-b border-white/15 py-3 text-left font-mono text-[12px] text-paper/55 hover:text-paper"
            >
              ··· ranks {shown.length + 1}–{hiddenMine ? myIndex : rows.length} · show all
            </button>
          )}
        </div>
      )}

      {me && (hiddenMine || !mine) && <YouBar row={mine} rank={mine ? myIndex + 1 : null} grid={grid} />}
    </div>
  );
}

function CallerLine({
  row,
  rank,
  grid,
  you,
  copying,
  fans,
  open,
  onToggle,
}: {
  row: Row;
  rank: number;
  grid: string;
  you: boolean;
  copying: boolean;
  fans: number;
  open: boolean;
  onToggle: () => void;
}) {
  const s = row.score;
  const dots = <Dots results={s.recent.slice(0, LAST).map((x) => x.result)} size={9} dark />;
  return (
    <li className={`border-b border-white/15 ${you ? "bg-accent text-ink" : ""}`} data-testid="caller-row">
      <div className={`${grid} py-4 md:py-5`}>
        <span className="display text-[22px]">{rank}</span>
        <span className="flex min-w-0 items-center gap-3">
          <Link href={`/u/${row.caller}`} aria-label="Open profile" className={`hidden h-9 w-9 shrink-0 rounded-full md:block ${you ? "bg-ink/20" : "bg-white/15 hover:bg-accent"}`} />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-2">
              <Link href={`/u/${row.caller}`} className="truncate text-[17px] font-semibold hover:underline" data-testid="caller-name">
                {you ? `You · ${row.name}` : row.name}
              </Link>
              {copying && (
                <span className="shrink-0 rounded-full border border-accent px-2 py-px font-mono text-[10px] font-bold tracking-[0.12em] text-accent uppercase">Copying</span>
              )}
            </span>
            <span className="mt-1 block md:hidden">{dots}</span>
          </span>
        </span>
        <span className="num hidden text-[15px] md:block">{row.calls}</span>
        <span className="display text-right text-[20px] md:text-left">{fmtHit(s.hitRate)}</span>
        <span className={`num hidden text-[15px] md:block ${you ? "" : s.edgePts !== null && s.edgePts > 0 ? "text-[#6fd39b]" : ""}`} data-testid="edge">
          {fmtEdge(s.edgePts)}
        </span>
        <span className="num hidden text-[15px] md:block" title={CONTRARIAN_HELP}>
          {s.contrarian}
        </span>
        <span className="hidden md:block">
          {s.settled < MIN_SETTLED_FOR_SCORE && you ? <span className="font-mono text-[11px]">needs {MIN_SETTLED_FOR_SCORE} settled</span> : dots}
        </span>
        <span className="flex items-center justify-end gap-1">
          <span className="hidden md:inline-flex">
            {you ? (
              <Link href="/new" className="inline-flex items-center gap-1 text-[14px] font-semibold hover:underline">
                Make a call <Icon name="chevronRight" className="h-4 w-4" />
              </Link>
            ) : (
              <FollowButton caller={row.caller} dark />
            )}
          </span>
          <button type="button" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} details for ${row.name}`} onClick={onToggle} className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
            <Icon name="chevronDown" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </span>
      </div>
      {open && (
        <div className="drop-in grid gap-4 pb-5 md:grid-cols-[48px_1fr] md:gap-x-4">
          <dl className="grid grid-cols-3 gap-3 md:col-start-2 md:grid-cols-5">
            {(
              [
                ["Edge", fmtEdge(s.edgePts), "md:hidden"],
                ["Contra", String(s.contrarian), "md:hidden"],
                ["Calls", String(row.calls), "md:hidden"],
                ["Settled", `${s.won}–${s.lost}`, ""],
                ["Open now", String(row.open), ""],
                ["Followers", String(fans), ""],
              ] as const
            ).map(([k, v, cls]) => (
              <div key={k} className={cls}>
                <dt className="font-mono text-[10px] tracking-[0.12em] uppercase opacity-60">{k}</dt>
                <dd className="display mt-1 text-[20px]" data-testid={k === "Followers" ? "follower-count" : undefined}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-2 md:col-start-2 md:flex-row md:items-center">
            {!you && (
              <span className="md:hidden [&>button]:min-h-12 [&>button]:w-full">
                <FollowButton caller={row.caller} dark />
              </span>
            )}
            <Link href={`/u/${row.caller}`} className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold hover:underline">
              Open profile <Icon name="chevronRight" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}

/** The viewer's own standing, pinned below the table (a sticky bar on phones). */
function YouBar({ row, rank, grid }: { row: Row | null; rank: number | null; grid: string }) {
  const needs = !row || row.score.settled < MIN_SETTLED_FOR_SCORE;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-accent text-ink md:static md:mt-0" data-testid="you-row">
      <div className={`${grid} wrap py-4 md:px-0`}>
        <span className="display text-[22px]">{rank ?? "–"}</span>
        <span className="min-w-0 truncate text-[16px] font-semibold">
          You<span className="hidden md:inline"> · {row?.name ?? "no calls yet"}</span>
          <span className="md:hidden"> · {needs ? `needs ${MIN_SETTLED_FOR_SCORE} settled` : fmtHit(row!.score.hitRate)}</span>
        </span>
        <span className="num hidden text-[15px] md:block">{row?.calls ?? 0}</span>
        <span className="display hidden text-[20px] md:block">{row ? fmtHit(row.score.hitRate) : "–"}</span>
        <span className="num hidden text-[15px] md:block">{row ? fmtEdge(row.score.edgePts) : "–"}</span>
        <span className="num hidden text-[15px] md:block">{row?.score.contrarian ?? 0}</span>
        <span className="hidden font-mono text-[11px] md:block">{needs ? `needs ${MIN_SETTLED_FOR_SCORE} settled` : ""}</span>
        <Link href="/new" className="col-span-2 inline-flex items-center justify-end gap-1 text-[15px] font-semibold whitespace-nowrap hover:underline md:col-span-1 md:justify-start">
          Make a call <Icon name="chevronRight" className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
