"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { CallView, CallerRecord, Side } from "@crier/core";
import { yesPrice } from "@crier/core";
import { PriceChart } from "@/components/PriceChart";
import { ShareBar, roomSplit } from "@/components/ShareBar";
import { TradePanel } from "@/components/TradePanel";
import { RecentTrades, useTape } from "@/components/TradeTape";
import { Takes, ThesisQuote, useSocial } from "@/components/Takes";
import { useLivePrice, useNow, usePhoenix, useSnapshot } from "@/components/hooks";
import { useMarket } from "@/components/useMarket";
import { ago, deadline, etDeadline, hms, pct, record, shortAddr, usd } from "@/components/format";
import { Icon, Star } from "@/components/ui";
import { Accordion } from "@/components/kit";
import { G2_ENABLED, HOUSE_CALLER } from "@/lib/env";
import { BackYourCall, CallerStakeBadge, useCallerStake } from "@/components/CallerStake";
import { useStake } from "@/components/CallStake";
import { ConvictionCard, StakeBadge, StakeBox } from "@/components/Conviction";
import { HoldHint } from "@/components/HoldHint";
import { PostPublishSheet } from "@/components/PostPublishSheet";
import { useActiveWallet } from "@/wallet/WalletContext";
import { LadderStrip } from "@/components/LadderStrip";

function StatBox({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="rounded-2xl border border-ink/15 px-5 py-4">
      <p className="text-[14px] text-ink-soft">{label}</p>
      <p className="num mt-1.5 font-mono text-[20px] font-medium sm:text-[22px]" data-testid={testId} suppressHydrationWarning>
        {children}
      </p>
    </div>
  );
}

/** The caller's place on this week's season board (only when ranked). */
function useSeasonRank(caller: string) {
  const [rank, setRank] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/season")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { callers?: { caller: string }[] } | null) => {
        const i = s?.callers?.findIndex((c) => c.caller === caller) ?? -1;
        if (live) setRank(i >= 0 ? i + 1 : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [caller]);
  return rank;
}

/** Phone only: Back / Fade within thumb reach until the full trade panel is on screen. */
function MobileTradeBar({ odds }: { odds: number | null }) {
  const [panelVisible, setPanelVisible] = useState(false);
  useEffect(() => {
    const el = document.getElementById("trade");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setPanelVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  if (odds === null) return null;
  const pick = (s: "yes" | "no") => window.dispatchEvent(new CustomEvent("crier:trade-side", { detail: s }));
  return (
    <>
      <div aria-hidden className="h-24 lg:hidden" />
      <div
        className={`fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] lg:hidden ${
          panelVisible ? "translate-y-full" : ""
        }`}
        aria-hidden={panelVisible}
      >
        <div className="grid grid-cols-2 gap-2">
          <button type="button" tabIndex={panelVisible ? -1 : 0} onClick={() => pick("yes")} className="press flex h-14 items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-ink">
            <Icon name="arrowUp" className="h-5 w-5" /> Back {pct(odds)}
          </button>
          <button type="button" tabIndex={panelVisible ? -1 : 0} onClick={() => pick("no")} className="press flex h-14 items-center justify-center gap-2 rounded-full bg-fade text-[17px] font-semibold text-ink">
            <Icon name="arrowDown" className="h-5 w-5" /> Fade {pct(1 - odds)}
          </button>
        </div>
      </div>
    </>
  );
}

export function CallClient({ initial, url }: { initial: CallView; url: string }) {
  const { data, reload } = useSnapshot(20_000);
  const now = useNow();
  const call = data?.calls.find((c) => c.address === initial.address) ?? initial;
  const caller: CallerRecord | undefined = data?.callers[call.caller];
  const { live, history } = useLivePrice(call.asset);
  const phoenix = usePhoenix(call.phase === "resolved" ? null : call.asset);
  const { market } = useMarket(call.market);
  const open = !!market && !market.resolved && now < market.endTs;
  const odds = market && open ? yesPrice(market, now) : call.phase === "live" ? call.yesPrice : null;
  const phase = call.phase === "live" && now >= call.endTs ? "resolvable" : call.phase;
  const shown = { ...call, phase };
  const name = call.caller === HOUSE_CALLER ? "Crier house" : shortAddr(call.caller);
  const social = useSocial(call.address);
  const wallet = useActiveWallet();
  const isCaller = wallet.publicKey?.toBase58() === call.caller;
  const { stake, reload: reloadStake } = useCallerStake(call, isCaller ? 10_000 : 30_000);
  const [preset, setPreset] = useState<{ side: Side; amount: number; at: number; submit?: boolean } | undefined>();
  // O1: /new opens the call with ?new=1 (and the create signature); the sheet shows once, to the caller.
  const [published, setPublished] = useState<{ sig: string | null } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("new") === "1") setPublished({ sig: q.get("tx") });
  }, []);
  const closePublished = useCallback(() => {
    setPublished(null);
    const u = new URL(window.location.href);
    u.searchParams.delete("new");
    u.searchParams.delete("tx");
    window.history.replaceState(null, "", u.toString());
  }, []);
  const { stake: locked, reload: reloadLocked } = useStake(call.address, G2_ENABLED ? (isCaller ? 10_000 : 30_000) : 0);
  const rank = useSeasonRank(call.caller);
  const tape = useTape(call.market);
  const split = useMemo(() => (tape ? roomSplit(tape.items) : null), [tape]);

  const status =
    phase === "live"
      ? "Open"
      : phase === "resolvable"
        ? "Awaiting price"
        : phase === "resolved"
          ? `Resolved · ${call.outcome.toUpperCase()}`
          : "Stale";

  const winningNow = live ? (call.direction === "above" ? live.price > call.target : live.price < call.target) : null;
  const diff = live ? ((live.price - call.target) / call.target) * 100 : 0;
  const pick = (side: Side, amount: number) => {
    setPreset({ side, amount, at: Date.now() });
    document.getElementById("trade")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <>
      <div className="wrap pt-6 pb-16 md:pt-10">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-3 font-mono text-[13px] tracking-[0.06em] text-ink-soft">
          <Link href="/#live" className="hover:text-ink">
            ← Live calls
          </Link>
          <span aria-hidden>/</span>
          <span>{call.asset}</span>
          <span aria-hidden>/</span>
          <span>{shortAddr(call.address)}</span>
        </nav>

        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="min-w-0">
            <header>
              <p className="flex flex-wrap items-center gap-3 font-mono text-[13px] tracking-[0.12em] uppercase">
                <span className="flex items-center gap-2 font-bold">
                  {phase === "live" ? <span className="live-dot" aria-hidden /> : <Star className="h-3.5 w-3.5 text-accent" />}
                  {status}
                </span>
                <span className="text-muted">/</span>
                <span className="text-muted">{call.asset}/USD</span>
                <span className="text-muted">/</span>
                <span className="text-muted">{call.direction}</span>
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {rank !== null && (
                  <Link
                    href="/season"
                    className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] text-paper uppercase"
                    data-testid="season-rank"
                  >
                    <Icon name="trophy" className="h-3.5 w-3.5" />
                    <span className="sm:hidden">#{rank}</span>
                    <span className="hidden sm:inline">Caller #{rank} this season</span>
                  </Link>
                )}
                {G2_ENABLED && <StakeBadge call={call} stake={locked} now={now} />}
                <CallerStakeBadge stake={stake} />
              </div>
              <h1 className="display mt-4 text-[40px] sm:text-[64px] xl:text-[76px]" data-testid="call-headline">
                {call.headline} <span suppressHydrationWarning>by {etDeadline(call.endTs)}</span>
              </h1>
              <p className="mt-4 max-w-2xl text-[16px] text-ink-soft sm:text-[18px]">
                Called by{" "}
                <Link href={`/u/${call.caller}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                  {name}
                </Link>
                {caller && caller.callsWon + caller.callsLost > 0 && <span className="text-muted"> ({record(caller.callsWon, caller.callsLost)})</span>} when{" "}
                {call.asset} was {usd(call.createdPrice)}
              </p>
              <ThesisQuote thesis={social.data?.thesis ?? null} hash={call.thesisHash} />
              <LadderStrip call={call} calls={data?.calls ?? []} />
            </header>

            <section aria-label="Price" className="mt-8 rounded-[28px] bg-ink p-6 text-paper sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="display text-[40px] sm:text-[56px]" data-testid="live-price">
                    {live ? usd(live.price) : "—"}
                  </p>
                  <p className="mt-1 font-mono text-[12px] text-paper/55" suppressHydrationWarning>
                    Pyth {call.asset}/USD · {live ? `publish ${ago(live.publishTime, now)}` : "reading the price account…"}
                  </p>
                </div>
                {live && phase !== "resolved" && (
                  <p className="rounded-full border border-white/15 px-4 py-2 font-mono text-[12px]">
                    {Math.abs(diff).toFixed(2)}% {diff >= 0 ? "above" : "below"} target ·{" "}
                    <span className={winningNow ? "text-paper" : "text-fade"}>{winningNow ? "would hit now" : "would miss now"}</span>
                  </p>
                )}
              </div>
              <div className="mt-6">
                {call.asset && <PriceChart asset={call.asset} target={call.target} history={history} settled={call.phase === "resolved" ? call.resolvedPrice : null} />}
              </div>
            </section>

            {G2_ENABLED && (
              <div className="mt-6">
                <ConvictionCard
                  call={call}
                  stake={locked}
                  now={now}
                  name={name}
                  holding={stake && stake.side !== "none" ? stake.holding : null}
                  copyHref={`/u/${call.caller}#copy`}
                />
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <StatBox label="Time left" testId="time-left">
                {phase === "live" ? hms(call.endTs, now) : "Ended"}
              </StatBox>
              <StatBox label="Opened at">{usd(call.createdPrice)}</StatBox>
              {phase === "resolved" && call.resolvedPrice !== null ? (
                <StatBox label="Settled at">{usd(call.resolvedPrice)}</StatBox>
              ) : (
                <StatBox label="Target">{usd(call.target)}</StatBox>
              )}
              <StatBox label="Phoenix perp (mainnet)" testId="phoenix-mark">
                {phoenix?.markPrice != null ? usd(phoenix.markPrice) : "—"}
              </StatBox>
            </div>
          </div>

          <aside className="min-w-0">
            <div className="relative z-30 space-y-4 lg:sticky lg:top-[120px]">
              {G2_ENABLED && isCaller && <StakeBox call={call} now={now} stake={locked} onDone={() => void reloadLocked()} />}
              <TradePanel
                call={shown}
                now={now}
                url={url}
                preset={preset}
                onChanged={() => {
                  reload();
                  void reloadStake();
                }}
              />
              <HoldHint call={shown} now={now} onPick={pick} />
              {isCaller && phase === "live" && stake?.side === "none" && <BackYourCall onBack={() => pick("yes", 10)} />}
              <RecentTrades market={call.market} />
            </div>
          </aside>
        </div>

        <div className="mt-16 grid gap-10 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-14">
          <div className="order-2 lg:order-1">
            <div className="lg:sticky lg:top-[120px]">
              <ShareBar call={call} url={url} split={split} />
            </div>
          </div>
          <div id="takes" className="order-1 min-w-0 scroll-mt-32 lg:order-2">
            <Takes call={call} social={social.data} onPosted={social.reload} />
            <Accordion title="How this call settles" className="mt-10">
              <p className="leading-relaxed text-ink-soft">
                After <span suppressHydrationWarning>{deadline(call.endTs)}</span>, the keeper settles it from the first Pyth {call.asset}/USD price
                published at or after the deadline. The Crier program checks that proof on-chain, so exactly one price qualifies and nobody
                picks it. If that price is {call.direction} {usd(call.target)}, Back pays 1 mUSDC per YES token; otherwise Fade pays 1 mUSDC
                per NO token (a tie counts as NO). The Phoenix mark is shown for context only. The caller earns 1% of trading volume, minus 20%
                to the Crier treasury.
              </p>
            </Accordion>
          </div>
        </div>
      </div>
      {phase === "live" && <MobileTradeBar odds={odds} />}
      {published && isCaller && phase === "live" && (
        <PostPublishSheet
          call={call}
          url={url}
          sig={published.sig}
          now={now}
          backed={stake?.side === "back"}
          stake={locked}
          onBack={(amount) => setPreset({ side: "yes", amount, at: Date.now(), submit: true })}
          onStaked={() => void reloadLocked()}
          onClose={closePublished}
        />
      )}
    </>
  );
}
