"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CallView, CallerRecord } from "@crier/core";
import { yesPrice } from "@crier/core";
import { PriceChart } from "@/components/PriceChart";
import { ShareBar } from "@/components/ShareBar";
import { TradePanel } from "@/components/TradePanel";
import { RecentTrades } from "@/components/TradeTape";
import { Takes, ThesisQuote, useSocial } from "@/components/Takes";
import { useLivePrice, useNow, usePhoenix, useSnapshot } from "@/components/hooks";
import { useMarket } from "@/components/useMarket";
import { ago, deadline, etDeadline, hms, pct, record, shortAddr, usd } from "@/components/format";
import { Star } from "@/components/ui";
import { G2_ENABLED, HOUSE_CALLER } from "@/lib/env";
import { BackYourCall, CallerStakeBadge, useCallerStake } from "@/components/CallerStake";
import { StakeBadge, StakeYourCall, useStake } from "@/components/CallStake";
import { useActiveWallet } from "@/wallet/WalletContext";
import { LadderStrip } from "@/components/LadderStrip";

const cents = (p: number) => `${Math.round(p * 100)}¢`;

function StatBox({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="rounded-2xl border border-ink/20 p-4">
      <p className="kicker">{label}</p>
      <p className="num mt-2 text-[18px] font-medium sm:text-[20px]" data-testid={testId} suppressHydrationWarning>
        {children}
      </p>
    </div>
  );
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
      <div aria-hidden className="h-40 lg:hidden" />
      <div
        className={`fixed inset-x-0 bottom-0 z-30 transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] lg:hidden ${
          panelVisible ? "translate-y-full" : ""
        }`}
        aria-hidden={panelVisible}
      >
        <div className="rounded-t-[26px] bg-ink px-5 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] text-paper shadow-[0_-12px_40px_-12px_rgb(0_0_0/0.5)]">
          <div className="mx-auto h-1 w-10 rounded-full bg-paper/30" />
          <div className="display mt-3 flex items-baseline justify-between text-[28px]">
            <span>{pct(odds)} YES</span>
            <span className="text-fade">{pct(1 - odds)} NO</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" tabIndex={panelVisible ? -1 : 0} onClick={() => pick("yes")} className="press rounded-2xl bg-paper py-3.5 text-[16px] font-semibold text-ink">
              Back · {cents(odds)}
            </button>
            <button type="button" tabIndex={panelVisible ? -1 : 0} onClick={() => pick("no")} className="press rounded-2xl bg-fade py-3.5 text-[16px] font-semibold text-ink">
              Fade · {cents(1 - odds)}
            </button>
          </div>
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
  const [preset, setPreset] = useState<{ side: "yes"; amount: number; at: number } | undefined>();
  const { stake: locked, reload: reloadLocked } = useStake(call.address, G2_ENABLED ? (isCaller ? 10_000 : 30_000) : 0);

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

  return (
    <>
      <div className="wrap pt-6 pb-16 md:pt-10">
        <nav aria-label="Breadcrumb" className="kicker flex flex-wrap items-center gap-3">
          <Link href="/#live" className="hover:text-ink">
            ← Live calls
          </Link>
          <span aria-hidden>/</span>
          <span>{call.asset}</span>
          <span aria-hidden>/</span>
          <span>{shortAddr(call.address)}</span>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_470px]">
          <header className="lg:col-start-1 lg:row-start-1">
            <p className="flex flex-wrap items-center gap-3 font-mono text-[13px] tracking-wide uppercase">
              <span className="flex items-center gap-2 font-bold">
                {phase === "live" ? <span className="live-dot" aria-hidden /> : <Star className="h-3.5 w-3.5 text-accent" />}
                {status}
              </span>
              <span className="text-muted">/</span>
              <span className="text-muted">{call.asset}/USD</span>
              <span className="text-muted">/</span>
              <span className="text-muted">{call.direction}</span>
            </p>
            <h1 className="display mt-4 text-[48px] sm:text-[76px] xl:text-[96px]" data-testid="call-headline">
              {call.headline} <span suppressHydrationWarning>by {etDeadline(call.endTs)}</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[16px] text-ink-soft sm:text-[18px]">
              Called by{" "}
              <Link href={`/u/${call.caller}`} className="font-semibold text-ink underline-offset-4 hover:underline">
                {name}
              </Link>
              {caller && caller.callsWon + caller.callsLost > 0 && <span className="text-muted"> ({record(caller.callsWon, caller.callsLost)})</span>} when{" "}
              {call.asset} was {usd(call.createdPrice)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <CallerStakeBadge stake={stake} />
              {G2_ENABLED && <StakeBadge call={call} stake={locked} />}
            </div>
            <ThesisQuote thesis={social.data?.thesis ?? null} callerName={name} />
            <LadderStrip call={call} calls={data?.calls ?? []} />
          </header>

          <div className="space-y-4 lg:col-start-1 lg:row-start-2">
            <section aria-label="Price" className="rounded-[28px] bg-ink p-5 text-paper sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="display text-[44px] sm:text-[64px]" data-testid="live-price">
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
                {call.asset && (
                  <PriceChart
                    asset={call.asset}
                    target={call.target}
                    history={history}
                    settled={call.phase === "resolved" ? call.resolvedPrice : null}
                  />
                )}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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

          <aside className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <div className="space-y-4 lg:sticky lg:top-28">
              {isCaller && phase === "live" && stake?.side === "none" && (
                <BackYourCall onBack={() => setPreset({ side: "yes", amount: 10, at: Date.now() })} />
              )}
              {G2_ENABLED && isCaller && <StakeYourCall call={call} now={now} stake={locked} onDone={() => void reloadLocked()} />}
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
            </div>
          </aside>

          <div className="space-y-6 lg:col-start-1 lg:row-start-3">
            <RecentTrades market={call.market} />
            <ShareBar call={call} url={url} />
            <Takes call={call} social={social.data} onPosted={social.reload} />
            <details className="group max-w-3xl border-t border-ink/20 pt-4">
              <summary className="flex cursor-pointer items-center justify-between text-[17px] font-semibold">
                How this call settles
                <span aria-hidden className="text-2xl transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 leading-relaxed text-ink-soft">
                After <span suppressHydrationWarning>{deadline(call.endTs)}</span>, anyone can settle it. The Crier program reads the Pyth{" "}
                {call.asset}/USD price account on Solana, takes the first price published in the window after the deadline, and
                resolves the pm-AMM market. If the price is {call.direction} {usd(call.target)}, Back pays 1 mUSDC per YES token;
                otherwise Fade pays 1 mUSDC per NO token (a tie counts as NO). The Phoenix mark is shown for context only. The
                caller earns 1% of trading volume, minus 20% to the Crier treasury.
              </p>
            </details>
          </div>
        </div>
      </div>
      {phase === "live" && <MobileTradeBar odds={odds} />}
    </>
  );
}
