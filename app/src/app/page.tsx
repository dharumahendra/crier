"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { sortFeed } from "@crier/core";
import { useLivePrice, useNow, useSnapshot } from "@/components/hooks";
import { ArrowRight, Asterisk, Kicker, Megaphone } from "@/components/ui";
import { Hero } from "@/components/landing/Hero";
import { CallerCard } from "@/components/landing/CallerCard";
import { Settlement } from "@/components/landing/Settlement";
import { useHistory, useLanding } from "@/components/landing/data";
import { SeasonBanner } from "@/components/landing/Additions";
import { LiveBoard, useSeasonRanks } from "@/components/landing/LiveBoard";
import { MakeCall } from "@/components/landing/MakeCall";

interface Totals {
  trades: number;
  volumeUsdc: number;
  creatorFeesUsdc: number;
  traders: { total: number };
}

function useTotals() {
  const [t, setT] = useState<Totals | null>(null);
  useEffect(() => {
    fetch("/api/stats")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && !j.error && setT(j))
      .catch(() => {});
  }, []);
  return t;
}

/** Counts up once the element scrolls into view. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - start) / 1200);
        setShown(value * (1 - Math.pow(1 - k, 4)));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);
  return <span ref={ref}>{format(shown)}</span>;
}

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n.toFixed(n >= 100 ? 0 : 1));
const money = (n: number) => `$${compact(n)}`;

function Marquee() {
  const words = ["Call it", "Back it", "Fade it", "Settled by Pyth"];
  const run = (k: number) => (
    <span key={k} className="flex shrink-0 items-center">
      {words.map((w) => (
        <span key={w} className="flex items-center">
          <span className="display px-6 text-[30px] tracking-[-0.04em] whitespace-nowrap uppercase md:px-10 md:text-[40px]">{w}</span>
          <Asterisk className="h-8 w-8 md:h-10 md:w-10" />
        </span>
      ))}
    </span>
  );
  return (
    <div className="overflow-hidden bg-accent py-3 text-ink md:py-4" aria-label="Call it. Back it. Fade it. Settled by Pyth.">
      <div className="marquee-track" aria-hidden>
        {[0, 1, 2, 3].map(run)}
      </div>
    </div>
  );
}

const STEPS = [
  {
    title: "Call",
    body: "Pick SOL or BTC, above or below a target, and an expiry from 16 minutes to 30 days. Seed it with 50+ mUSDC. Crier's relayer pays the network fees.",
    icon: <Megaphone className="h-10 w-10" />,
  },
  {
    title: "Market",
    body: "Your call becomes a pm-AMM market owned by your personal PDA. Fair opening odds come from the live Pyth price and 30-day volatility.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-10 w-10" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
        <path d="M3 3v18h18" />
        <rect x="7" y="8" width="3" height="6" rx="0.5" />
        <path d="M8.5 5v3M8.5 14v3" />
        <rect x="14" y="6" width="3" height="6" rx="0.5" />
        <path d="M15.5 3v3M15.5 12v3" />
      </svg>
    ),
  },
  {
    title: "Back / Fade",
    body: "Followers buy YES or NO from $1. Every trade routes 1% to your caller vault.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-10 w-10" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 7H5M9 3 5 7l4 4M4 17h15M15 13l4 4-4 4" />
      </svg>
    ),
  },
  {
    title: "Settle & claim",
    body: "After the deadline the first Pyth price settles it, checked by the program. Winners claim, you withdraw fees.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-10 w-10" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.5l2.4 1.8 3-.2.9 2.9 2.4 1.8-.9 2.9.9 2.9-2.4 1.8-.9 2.9-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.9-2.4-1.8.9-2.9-.9-2.9 2.4-1.8.9-2.9 3 .2Z" />
        <path d="m8.5 12 2.4 2.4 4.6-4.8" />
      </svg>
    ),
  },
];

const CALLER_STEPS = [
  ["Call it.", "One sentence, one signature. The market opens at a fair price from Pyth."],
  ["They trade it.", "Every Back and Fade pays a 1% fee. 80% of it lands in your vault."],
  ["You withdraw.", "Anytime, from a vault only your wallet can sign for."],
];

const FAQ = [
  {
    q: "Do I need SOL for gas?",
    a: "No. When you first tap, the instant wallet in your browser gets 1,000 test mUSDC and a little devnet SOL for trade fees. Making a call costs almost no SOL: Crier's relayer pays the network fee and the market's rent, and you only pay a small rent for your own liquidity position. Your own wallet can get test funds from the wallet menu.",
  },
  {
    q: "What if the price feed stalls?",
    a: "Nothing changes. A call settles on the first Pyth price published at or after its deadline: the program checks that update's previous publish time is before the deadline, so exactly one price qualifies however long Pyth takes. Pyth keeps that update permanently, so a late feed or a slow keeper only delays settlement. There is no admin override.",
  },
  {
    q: "How are opening odds set?",
    a: "From the live Pyth price, the distance to the target, the time left and 30-day realized volatility, using a fair-value formula. The caller's liquidity opens the market at that price; trades move it from there.",
  },
  {
    q: "Who can resolve a call?",
    a: "Anyone, once it has expired, by posting that first Pyth update. The Crier program checks the price itself and never takes an outcome from whoever sends the transaction. Crier's keeper does it automatically within a minute or two.",
  },
  {
    q: "Is this real money?",
    a: "No. Crier runs on Solana devnet with mUSDC test tokens that have no value. It is a hackathon prototype and not financial advice.",
  },
];

export default function Home() {
  const { data, error } = useSnapshot();
  const now = useNow();
  const totals = useTotals();
  const landing = useLanding();
  const history = useHistory();
  const btc = useLivePrice("BTC").live;

  const calls = useMemo(() => sortFeed(data?.calls ?? []), [data]);
  const live = useMemo(() => calls.filter((c) => c.phase === "live" && c.endTs > now), [calls, now]);
  const trading = live.filter((c) => c.yesPrice !== null);
  const featured = trading[0] ?? null;
  const next = live.length ? live.reduce((a, b) => (b.endTs < a.endTs ? b : a)) : null;
  const lastSettled = useMemo(
    () => calls.filter((c) => c.phase === "resolved" && c.resolvedPrice !== null).sort((a, b) => b.endTs - a.endTs)[0] ?? null,
    [calls],
  );

  const { season, seasonRows, rankOf, picks } = useSeasonRanks(calls, data?.callers, now);

  const quote = useMemo(() => {
    const t = landing?.thesis ?? {};
    const c = [...live, ...calls].find((x) => t[x.address]);
    return c ? { text: t[c.address], caller: c.caller, call: c.address } : null;
  }, [landing, live, calls]);

  const top = useMemo(() => {
    const list = Object.values(data?.callers ?? {});
    const seasonTop = seasonRows[0]?.caller;
    return (
      (seasonTop && data?.callers[seasonTop]) ||
      list.sort((a, b) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0) || b.callsTotal - a.callsTotal)[0] ||
      null
    );
  }, [data, seasonRows]);
  const topVolume =
    top && landing ? calls.filter((c) => c.caller === top.caller).reduce((s, c) => s + (landing.perCall[c.address]?.volume ?? 0), 0) : null;

  return (
    <>
      <SeasonBanner season={season} now={now} />
      <Hero
        featured={featured}
        second={trading.find((c) => c !== featured && c.caller !== featured?.caller) ?? trading[1] ?? null}
        settled={lastSettled}
        next={next}
        quote={quote}
        season={{ id: season.id, top: seasonRows[0] ?? null }}
        btc={btc}
        btcHistory={history.BTC}
        traders={totals?.traders.total ?? null}
        now={now}
      />

      <Marquee />

      {/* (02) How a call lives */}
      <section id="how" className="scroll-mt-24 bg-ink text-paper">
        <div className="wrap py-20 md:py-28">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <Kicker n="02" className="text-paper/60">
              How a call lives
            </Kicker>
            <h2 className="display text-[54px] md:text-right md:text-[96px] lg:text-[112px]">
              From hunch to
              <br />
              settled market.
            </h2>
          </div>
          <ol className="mt-14 space-y-4">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className={`grid gap-6 rounded-[28px] p-7 md:sticky md:grid-cols-[1fr_1.15fr] md:p-12 ${
                  i === STEPS.length - 1 ? "bg-accent text-ink" : "bg-char text-paper"
                }`}
                style={{ top: `${112 + i * 22}px` }}
              >
                <div className="flex gap-6">
                  <span className="num mt-2 text-[13px] opacity-60">0{i + 1}</span>
                  <h3 className="display text-[48px] md:text-[80px]">{s.title}</h3>
                </div>
                <div>
                  <span className={i === STEPS.length - 1 ? "text-ink" : "text-accent"}>{s.icon}</span>
                  <p className="mt-5 max-w-xl text-[17px] leading-relaxed md:text-[20px]">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* (03) Live calls: a preview; the full board is /live */}
      <LiveBoard
        variant="preview"
        data={data}
        error={error}
        now={now}
        calls={calls}
        landing={landing}
        history={history}
        rankOf={rankOf}
        picks={picks}
      />

      {/* (04) For callers */}
      <section className="bg-paper-deep">
        <div className="wrap grid items-start gap-12 py-20 md:grid-cols-[1.15fr_1fr] md:py-28 lg:gap-16">
          <div>
            <Kicker n="04">For callers</Kicker>
            <h2 className="display mt-6 text-[50px] md:text-[72px] lg:text-[80px]">Your reputation, on-chain. Your fee, every trade.</h2>
            <p className="mt-8 max-w-2xl text-[18px] leading-relaxed text-ink-soft md:text-[19px]">
              Every call writes to your CallerProfile: wins, losses, admin-settled. No screenshots, no deleted tweets. Fees accrue in a vault only your
              PDA can sign for — 80% to you, withdraw anytime.
            </p>
            <ol className="mt-10 border-t-2 border-ink">
              {CALLER_STEPS.map(([t, b], i) => (
                <li key={t} className="grid grid-cols-[40px_1fr] gap-x-4 gap-y-2 border-b border-rule py-5 sm:grid-cols-[40px_220px_1fr]">
                  <span className="num pt-1 text-[13px] font-bold text-accent">0{i + 1}</span>
                  <span className="display text-[24px] tracking-[-0.05em]">{t}</span>
                  <span className="col-start-2 text-[15px] leading-relaxed text-ink-soft sm:col-start-3">{b}</span>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-6">
              <MakeCall label="Make your first call" />
              <Link href="/callers" className="inline-flex items-center gap-2 text-[16px] font-semibold hover:text-accent-deep">
                See top callers <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
          {top ? (
            <CallerCard
              rec={top}
              calls={calls}
              rank={rankOf.get(top.caller)}
              volume={topVolume}
              fees={landing?.feesByCaller[top.caller]}
              recent={landing?.recentByCaller[top.caller]}
              now={now}
            />
          ) : (
            <div className="h-96 rounded-[32px] bg-ink/90" />
          )}
        </div>
      </section>

      {/* (05) Settlement */}
      <Settlement example={lastSettled} />

      {/* Traction */}
      <section className="bg-ink text-paper">
        <div className="border-t border-white/15">
          <div className="wrap grid grid-cols-2 md:grid-cols-4">
            {[
              { v: totals?.traders.total, f: whole, l: "unique wallets" },
              { v: totals?.trades, f: whole, l: "trades" },
              { v: totals?.volumeUsdc, f: money, l: "mUSDC volume" },
              { v: totals?.creatorFeesUsdc, f: money, l: "fees to callers" },
            ].map((s, i) => (
              <div key={s.l} className={`border-white/15 px-2 py-10 md:px-6 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b md:border-b-0" : ""} md:border-r`}>
                <p className="display text-[48px] md:text-[72px]">{s.v === undefined ? "…" : <CountUp value={s.v} format={s.f} />}</p>
                <p className="mt-2 font-mono text-[13px] text-paper/60">{s.l}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="wrap pb-8 text-right font-mono text-[12px] text-paper/45">
          <Link href="/stats" className="hover:text-paper">
            Every trade, with explorer links →
          </Link>
        </p>
      </section>

      {/* FAQ */}
      <section id="faq" className="wrap grid scroll-mt-24 gap-10 py-20 md:grid-cols-[1fr_1.6fr] md:py-28">
        <h2 className="display text-[54px] md:text-[80px]">Questions, answered.</h2>
        <div className="border-t border-rule">
          {FAQ.map((f, i) => (
            <details key={f.q} open={i === 0} className="group border-b border-rule py-6">
              <summary className="flex cursor-pointer items-center justify-between gap-6">
                <span className="display text-[24px] tracking-[-0.04em] md:text-[32px]">{f.q}</span>
                <span aria-hidden className="text-[32px] leading-none transition-transform duration-300 group-open:rotate-45 group-open:text-accent">
                  +
                </span>
              </summary>
              <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-soft md:text-[18px]">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Closing call to action */}
      <section className="bg-accent text-ink">
        <div className="wrap py-16 md:py-24">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-6">
            <h2 className="display text-[clamp(56px,9vw,136px)] leading-[0.9] tracking-[-0.065em]">
              Got a call?
              <br />
              Say it out loud.
            </h2>
            <MakeCall big className="md:mb-1" />
          </div>
          <ol className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-[16px] font-semibold">
            {["Free on devnet", "One sentence, one signature", "Earn on every trade"].map((t, i) => (
              <li key={t} className="flex items-baseline gap-2">
                <span className="num text-[11px] font-bold">0{i + 1}</span> {t}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
