"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CallView, CallerRecord } from "@crier/core";
import { callerScore } from "@crier/core";
import { PRIZE_POOL, seasonLabel, type CallerRow, type Season } from "@/lib/season";
import { HOUSE_CALLER } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";
import { FollowButton } from "../Follow";
import { Dots } from "../kit";
import { shortAddr } from "../format";
import { Icon, Star } from "../ui";

const DISMISS_DAYS = 7;
const KEY = "crier:season-banner-dismissed";

/** Page 01 v2: the season prize banner as a floating toast, dismissable for 7 days (localStorage). */
export function SeasonBanner({ season, now }: { season: Season; now: number }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const at = Number(localStorage.getItem(KEY) ?? 0);
    setHidden(Date.now() - at < DISMISS_DAYS * 86_400_000);
  }, []);
  if (hidden) return null;
  const left = Math.max(0, season.end - now);
  const ends = `${Math.floor(left / 86_400)}d ${Math.floor((left % 86_400) / 3600)}h`;
  return (
    // Floating toast, bottom-left (z:60): above the page and the sticky navbar, so it never
    // pushes or covers the hero. Bottom-right stays free for the app's toasts and tx sheet.
    <div
      data-testid="season-banner"
      className="toast-in fixed inset-x-3 bottom-3 z-[60] flex items-center gap-3 rounded-[20px] bg-accent py-3 pr-2 pl-4 text-ink shadow-[0_20px_50px_-16px_rgb(0_0_0/0.6)] sm:inset-x-auto sm:bottom-6 sm:left-6 sm:w-[560px] sm:gap-4 sm:py-4 sm:pr-3 sm:pl-5"
    >
      <Star spikes={14} className="h-10 w-10 shrink-0 sm:h-12 sm:w-12" />
      <Link href="/season" className="min-w-0 flex-1 after:absolute after:inset-0 sm:after:hidden">
        <span className="block font-mono text-[11px] font-bold tracking-[0.14em] uppercase" suppressHydrationWarning>
          {seasonLabel(season)} · <span className="hidden sm:inline">ends in </span>
          {ends}
        </span>
        <span className="display mt-0.5 block text-[17px] sm:text-[20px]">
          <span className="hidden sm:inline">{PRIZE_POOL} test mUSDC for the sharpest callers.</span>
          <span className="sm:hidden">{PRIZE_POOL} test mUSDC up for grabs</span>
        </span>
      </Link>
      <Link href="/season" className="press relative hidden h-11 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-[15px] font-semibold text-paper sm:inline-flex">
        Leaderboard <Icon name="chevronRight" className="h-4 w-4" />
      </Link>
      <button
        type="button"
        aria-label="Dismiss for a week"
        onClick={() => {
          localStorage.setItem(KEY, String(Date.now()));
          setHidden(true);
        }}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-ink/10"
      >
        <Icon name="plus" className="h-6 w-6 rotate-45" />
      </button>
    </div>
  );
}

/** The wallet's copy vaults, by caller (for the COPYING tag). */
export function useCopying() {
  const me = useActiveWallet().publicKey?.toBase58() ?? null;
  const [set, setSet] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!me) return;
    fetch(`/api/copy/vaults?follower=${me}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { vaults?: { caller: string }[] } | null) => j?.vaults && setSet(new Set(j.vaults.map((v) => v.caller))))
      .catch(() => {});
  }, [me]);
  return set;
}

/** Page 01 v2: Following is empty, so suggest this week's three sharpest callers. */
export function FollowingEmpty({
  picks,
  calls,
  callers,
  following,
}: {
  picks: { caller: string; rank: number | null; row: CallerRow | null }[];
  calls: CallView[];
  callers: Record<string, CallerRecord>;
  following: number;
}) {
  const copying = useCopying();
  if (following > 0)
    return (
      <p className="mt-10 text-[18px] text-ink-soft" data-testid="following-empty">
        Nobody you follow has a call on the board.{" "}
        <Link href="/callers" className="font-semibold text-ink underline underline-offset-4">
          Find more callers
        </Link>
        .
      </p>
    );
  return (
    <div className="mt-10 grid gap-8 rounded-[24px] border-2 border-dashed border-ink/70 p-5 sm:p-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] lg:items-center" data-testid="following-empty">
      <div>
        <p className="hidden font-mono text-[11px] tracking-[0.14em] text-muted uppercase sm:block">Following · empty</p>
        <h3 className="display mt-1 text-[30px] sm:mt-3 sm:text-[40px]">Nobody to follow yet.</h3>
        <p className="mt-2 text-[16px] text-ink-soft">
          <span className="hidden sm:inline">Follow callers to see only their calls here. </span>Start with this week’s sharpest {picks.length === 1 ? "one" : picks.length === 2 ? "two" : "three"}.
        </p>
      </div>
      <ul className="divide-y divide-rule sm:grid sm:grid-cols-3 sm:items-start sm:gap-3 sm:divide-y-0">
        {picks.map((p) => {
          const name = p.caller === HOUSE_CALLER ? "Crier house" : shortAddr(p.caller);
          const score = callerScore(p.caller, calls);
          const results = score.recent.map((r) => r.result);
          return (
            <li key={p.caller} className="flex items-center gap-3 py-4 sm:block sm:rounded-[20px] sm:bg-ink sm:p-4 sm:text-paper">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span aria-hidden className="h-10 w-10 shrink-0 rounded-full bg-ink sm:bg-accent" />
                <span className="min-w-0">
                  <Link href={`/u/${p.caller}`} className="block truncate text-[17px] font-semibold hover:underline">
                    {name}
                  </Link>
                  <span className="hidden font-mono text-[11px] text-accent sm:block">
                    {p.rank ? `#${p.rank} · ${p.row!.edgePts >= 0 ? "+" : "−"}${Math.abs(p.row!.edgePts).toFixed(1)} pts` : `${callers[p.caller]?.callsWon ?? 0}–${callers[p.caller]?.callsLost ?? 0}`}
                  </span>
                  <span className="sm:hidden">
                    <Dots results={results} />
                  </span>
                </span>
              </div>
              {copying.has(p.caller) && (
                <span className="mt-3 hidden w-fit items-center gap-1.5 rounded-full border border-accent px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-[0.12em] text-accent uppercase sm:inline-flex">
                  <Icon name="copy" className="h-3.5 w-3.5" /> Copying
                </span>
              )}
              <span className="mt-3 hidden sm:block">
                <Dots results={results} dark />
              </span>
              <span className="shrink-0 sm:hidden [&>button]:min-h-11">
                <FollowButton caller={p.caller} />
              </span>
              <span className="mt-4 hidden sm:block [&>button]:min-h-11 [&>button]:w-full">
                <FollowButton caller={p.caller} dark />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
