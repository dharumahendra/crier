"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { callerAuthorityUsdc, sortFeed, tokenAmount, toUsdc, type CallView, type CallerRecord } from "@crier/core";
import { CallRow, callerName } from "@/components/CallRow";
import { useLivePrice, useNow, useSnapshot } from "@/components/hooks";
import { hms, usd } from "@/components/format";
import { ArrowRight, Asterisk, Kicker, Megaphone, Star } from "@/components/ui";
import { useActiveWallet } from "@/wallet/WalletContext";
import { TradeTape } from "@/components/TradeTape";
import { useFollowing } from "@/components/Follow";

type Filter = "all" | "following" | "SOL" | "BTC" | "soon" | "settled";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "following", label: "Following" },
  { id: "SOL", label: "SOL" },
  { id: "BTC", label: "BTC" },
  { id: "soon", label: "Ending soon" },
  { id: "settled", label: "Settled" },
];
const SOON_SECS = 3600;
const cents = (p: number) => `${Math.round(p * 100)}¢`;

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

function Letters({ text, delay = 0 }: { text: string; delay?: number }) {
  return (
    <span aria-label={text} className="inline-block">
      {[...text].map((ch, i) => (
        <span key={i} aria-hidden className="letter" style={{ animationDelay: `${delay + i * 60}ms` }}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/** Back/Fade switch in the hero: odds from a real open call, flips every 2.4 s; links to the live calls board. */
function HeroSwitch({ call }: { call: CallView | null }) {
  const [fade, setFade] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setFade((f) => !f), 2400);
    return () => clearInterval(t);
  }, []);
  const y = call?.yesPrice ?? 0.5;
  const body = (
    <span
      className="relative flex -rotate-[5deg] items-center rounded-full bg-paper"
      style={{
        ["--sw" as string]: "clamp(200px, 21vw, 370px)",
        ["--sh" as string]: "clamp(96px, 10vw, 176px)",
        ["--sp" as string]: "clamp(8px, 0.9vw, 14px)",
        width: "var(--sw)",
        height: "var(--sh)",
        padding: "var(--sp)",
      }}
    >
      <span
        aria-hidden
        className="knob absolute aspect-square rounded-full bg-accent"
        style={{ top: "var(--sp)", bottom: "var(--sp)", left: "var(--sp)", transform: fade ? "translateX(calc(var(--sw) - 100% - 2 * var(--sp)))" : "none" }}
      />
      {/* Each label sits in a box exactly the knob's size at the knob's two resting spots, so the text is centred in the circle. */}
      <span className="relative z-10 flex h-full w-full items-center justify-between text-center font-display leading-none">
        <span
          className={`flex aspect-square h-full flex-col items-center justify-center transition-colors duration-500 ${fade ? "text-accent" : "text-ink"}`}
        >
          <span className="block text-[clamp(12px,1.2vw,20px)] font-bold tracking-[0.12em]">↗ BACK</span>
          <span className="block text-[clamp(22px,2.4vw,42px)] font-extrabold">{cents(y)}</span>
        </span>
        <span
          className={`flex aspect-square h-full flex-col items-center justify-center transition-colors duration-500 ${fade ? "text-ink" : "text-accent"}`}
        >
          <span className="block text-[clamp(12px,1.2vw,20px)] font-bold tracking-[0.12em]">↘ FADE</span>
          <span className="block text-[clamp(22px,2.4vw,42px)] font-extrabold">{cents(1 - y)}</span>
        </span>
      </span>
    </span>
  );
  return (
    <Link href="/#live" aria-label="See live calls" className="shrink-0">
      {body}
    </Link>
  );
}

function Ticker({ label, value }: { label: string; value: string }) {
  return (
    <span className="ticker flex items-baseline gap-3 text-[13px] whitespace-nowrap uppercase lg:text-[15px]">
      {label}
      <span className="text-accent" suppressHydrationWarning>
        {value}
      </span>
    </span>
  );
}

function MobileCard({ call, now }: { call: CallView; now: number }) {
  const y = call.yesPrice ?? 0.5;
  return (
    <div className="w-[86%] shrink-0 snap-center rounded-[26px] bg-ink p-5 text-paper">
      <div className="flex items-center justify-between font-mono text-[12px]">
        <span className="text-paper/70">{callerName(call.caller)}</span>
        <span className="text-accent" suppressHydrationWarning>
          {hms(call.endTs, now)}
        </span>
      </div>
      <Link href={`/c/${call.address}`} className="display mt-6 block text-[38px]">
        {call.headline}
      </Link>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Link href={`/c/${call.address}?side=yes`} className="press rounded-2xl bg-paper py-3.5 text-center text-[16px] font-semibold text-ink">
          Back {cents(y)}
        </Link>
        <Link href={`/c/${call.address}?side=no`} className="press rounded-2xl bg-fade py-3.5 text-center text-[16px] font-semibold text-ink">
          Fade {cents(1 - y)}
        </Link>
      </div>
    </div>
  );
}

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
    body: "After expiry the keeper reads the Pyth feed inside its window and resolves. Winners claim, you withdraw fees.",
    icon: (
      <svg viewBox="0 0 24 24" className="h-10 w-10" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.5l2.4 1.8 3-.2.9 2.9 2.4 1.8-.9 2.9.9 2.9-2.4 1.8-.9 2.9-3-.2L12 21.5l-2.4-1.8-3 .2-.9-2.9-2.4-1.8.9-2.9-.9-2.9 2.4-1.8.9-2.9 3 .2Z" />
        <path d="m8.5 12 2.4 2.4 4.6-4.8" />
      </svg>
    ),
  },
];

const FAQ = [
  {
    q: "Do I need SOL for gas?",
    a: "No. When you first tap, the instant wallet in your browser gets 1,000 test mUSDC and a little devnet SOL for trade fees. Making a call costs almost no SOL: Crier's relayer pays the network fee and the market's rent, and you only pay a small rent for your own liquidity position. Your own wallet can get test funds from the wallet menu.",
  },
  {
    q: "What if the price feed stalls?",
    a: "A call settles only from a Pyth price published inside its window after expiry (SOL 75 s, BTC 150 s). If none lands, anyone can settle it later from the first Pyth price after expiry: the program checks that update's previous publish time is before expiry, so exactly one price qualifies. There is no admin override.",
  },
  {
    q: "How are opening odds set?",
    a: "From the live Pyth price, the distance to the target, the time left and 30-day realized volatility, using a fair-value formula. The caller's liquidity opens the market at that price; trades move it from there.",
  },
  {
    q: "Who can resolve a call?",
    a: "Anyone, once it has expired. The Crier program reads the Pyth price account itself and never takes an outcome from whoever sends the transaction. Crier's keeper does it automatically within a minute or two.",
  },
  {
    q: "Is this real money?",
    a: "No. Crier runs on Solana devnet with mUSDC test tokens that have no value. It is a hackathon prototype and not financial advice.",
  },
];

function TopCaller({ rec, since }: { rec: CallerRecord; since: number | null }) {
  const { connection } = useActiveWallet();
  const [fees, setFees] = useState<number | null>(null);
  useEffect(() => {
    connection
      .getAccountInfo(callerAuthorityUsdc(new PublicKey(rec.caller)))
      .then((i) => setFees(toUsdc(tokenAmount(i?.data) ?? 0n)))
      .catch(() => setFees(null));
  }, [connection, rec.caller]);
  const settled = rec.callsWon + rec.callsLost;
  const initials = rec.caller.slice(0, 2).toUpperCase();
  return (
    <div className="rounded-[32px] bg-ink p-6 text-paper sm:p-10">
      <p className="kicker text-paper/50">Top caller right now</p>
      <div className="mt-4 flex items-center gap-4">
        <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full bg-paper font-display text-xl font-extrabold text-ink">
          {initials}
          <Star className="absolute -top-0.5 -right-0.5 h-5 w-5 text-accent" />
        </span>
        <div className="min-w-0">
          <p className="display truncate text-[30px]">{callerName(rec.caller)}</p>
          <p className="font-mono text-[12px] text-paper/60" suppressHydrationWarning>
            {rec.caller.slice(0, 4)}…{rec.caller.slice(-4)}
            {since && <> · since {new Date(since * 1000).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</>}
          </p>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          ["Record", `${rec.callsWon}–${rec.callsLost}`],
          ["Hit rate", settled > 0 && rec.winRate != null ? `${Math.round(rec.winRate * 100)}%` : "–"],
          ["Calls", String(rec.callsTotal)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-char p-4">
            <p className="text-[13px] text-paper/60">{k}</p>
            <p className="display mt-2 text-[30px] sm:text-[36px]">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-accent p-5">
        <div>
          <p className="text-[13px] text-paper/70">Fees waiting in the caller vault</p>
          <p className="num mt-1 text-[24px] font-bold text-accent sm:text-[30px]">{fees === null ? "…" : `${fees.toFixed(2)} mUSDC`}</p>
        </div>
        <Link href={`/u/${rec.caller}`} className="press shrink-0 rounded-full bg-accent px-5 py-2.5 text-[15px] font-semibold text-ink hover:bg-accent-deep">
          Profile
        </Link>
      </div>
    </div>
  );
}

export default function Home() {
  const { data, error } = useSnapshot();
  const now = useNow();
  const totals = useTotals();
  const sol = useLivePrice("SOL").live;
  const btc = useLivePrice("BTC").live;
  const [filter, setFilter] = useState<Filter>("all");
  const [more, setMore] = useState(false);
  const [slide, setSlide] = useState(0);
  const { following: followed } = useFollowing();

  const calls = useMemo(() => sortFeed(data?.calls ?? []), [data]);
  const live = useMemo(() => calls.filter((c) => c.phase === "live" && c.endTs > now), [calls, now]);
  const featured = live.find((c) => c.yesPrice !== null) ?? null;
  const settledToday = calls.filter((c) => c.phase === "resolved" && now - c.endTs < 86_400).length;
  const nextExpiry = live.length ? Math.min(...live.map((c) => c.endTs)) : null;

  const board = useMemo(() => {
    const active = calls.filter((c) => c.phase !== "resolved" && c.phase !== "stale");
    const done = calls.filter((c) => c.phase === "resolved" || c.phase === "stale").sort((a, b) => b.endTs - a.endTs);
    switch (filter) {
      case "SOL":
      case "BTC":
        return [...active, ...done.slice(0, 4)].filter((c) => c.asset === filter);
      case "soon":
        return active.filter((c) => c.phase === "live" && c.endTs - now <= SOON_SECS);
      case "settled":
        return done;
      case "following":
        return [...active, ...done.slice(0, 20)].filter((c) => followed.has(c.caller));
      default:
        return [...active, ...done.slice(0, 4)];
    }
  }, [calls, filter, now, followed]);
  const shownRows = more ? board : board.slice(0, 8);

  const top = useMemo(() => {
    const list = Object.values(data?.callers ?? {});
    return list.sort((a, b) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0) || b.callsTotal - a.callsTotal)[0] ?? null;
  }, [data]);
  const topSince = top ? Math.min(...calls.filter((c) => c.caller === top.caller).map((c) => c.createdTs)) : null;

  return (
    <>
      {/* PAGE 01 hero (desktop, dark) */}
      <section className="relative hidden overflow-hidden bg-ink text-paper md:block" aria-labelledby="hero-title">
        <Star className="spin-slow absolute top-8 left-6 h-7 w-7 text-accent" />
        <div className="wrap pt-24 pb-10 lg:pt-32">
          <h1 id="hero-title" className="text-center">
            <span className="block -rotate-2 font-sans text-[clamp(36px,3.9vw,58px)] font-medium tracking-[-0.03em]">The prediction market where</span>
            <span className="mt-[clamp(24px,3vw,48px)] flex items-center justify-center gap-[clamp(12px,2vw,32px)]">
              <span className="hero-wide text-[clamp(60px,8.6vw,150px)] whitespace-nowrap">
                <Letters text="CALLS" />
              </span>
              <HeroSwitch call={featured} />
              <span className="hero-wide text-[clamp(60px,8.6vw,150px)] whitespace-nowrap">
                <Letters text="MEET" delay={360} />
              </span>
            </span>
            <span className="relative mx-auto mt-2 block w-fit">
              <span className="hero-serif block text-[clamp(110px,15vw,250px)]">conviction</span>
              <Star className="spin-slow absolute right-[-9%] bottom-[2%] h-[clamp(48px,6vw,96px)] w-[clamp(48px,6vw,96px)] text-accent" />
            </span>
          </h1>
          <div className="mt-16 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-white/15 pt-7">
            <Ticker label="SOL/USD" value={sol ? usd(sol.price) : "…"} />
            <Ticker label="BTC/USD" value={btc ? usd(btc.price) : "…"} />
            <Ticker label="Open calls" value={data ? String(live.length) : "…"} />
            <Ticker label="Settled today" value={data ? String(settledToday) : "…"} />
            <Ticker label="Next expiry" value={nextExpiry ? hms(nextExpiry, now) : "—"} />
          </div>
        </div>
      </section>

      {/* PAGE 01-M hero (phone, light) */}
      <section className="wrap pt-8 pb-8 md:hidden">
        <Kicker n="01">Prediction markets for callers</Kicker>
        <h1 className="display mt-4 text-[54px]">Make the call. Let them back it or fade it.</h1>
        <p className="mt-4 text-[17px] leading-snug text-ink-soft">
          Your SOL &amp; BTC calls become live markets. Followers Back or Fade, Pyth settles, you keep 80% of a 1% fee on every
          trade.
        </p>
        <Link href="/new" className="press mt-6 flex items-center justify-between rounded-2xl bg-ink px-6 py-5 text-[17px] font-semibold text-paper">
          Make your first call
          <ArrowRight className="h-5 w-5" />
        </Link>
        {live.length > 0 && (
          <>
            <div
              className="no-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5"
              onScroll={(e) => {
                const el = e.currentTarget;
                setSlide(Math.round(el.scrollLeft / (el.scrollWidth / Math.min(live.length, 6))));
              }}
            >
              {live.slice(0, 6).map((c) => (
                <MobileCard key={c.address} call={c} now={now} />
              ))}
            </div>
            <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
              {live.slice(0, 6).map((c, i) => (
                <span key={c.address} className={`h-1.5 rounded-full transition-all ${i === slide ? "w-6 bg-ink" : "w-1.5 bg-ink/25"}`} />
              ))}
            </div>
          </>
        )}
      </section>

      <Marquee />
      <TradeTape />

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

      {/* (03) Live calls */}
      <section id="live" className="wrap scroll-mt-24 py-20 md:py-28">
        <Kicker n="03">On the board right now</Kicker>
        <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <h2 className="display text-[64px] md:text-[112px] lg:text-[128px]">Live calls</h2>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0" role="group" aria-label="Filter calls">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setMore(false);
                }}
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
          <p className="mt-10 text-[18px] text-ink-soft" data-testid="following-empty">
            {followed.size === 0 ? "You don't follow anyone yet." : "Nobody you follow has a call on the board."}{" "}
            <Link href="/callers" className="font-semibold text-ink underline underline-offset-4">
              Find callers to follow
            </Link>
            .
          </p>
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
            <CallRow key={c.address} call={c} now={now} />
          ))}
        </ul>
        {board.length > shownRows.length && (
          <button type="button" onClick={() => setMore(true)} className="press mt-8 rounded-full border border-ink px-6 py-3 text-[15px] font-medium hover:bg-ink hover:text-paper">
            Show all {board.length}
          </button>
        )}
      </section>

      {/* (04) For callers */}
      <section className="bg-paper-deep">
        <div className="wrap grid items-center gap-12 py-20 md:grid-cols-[1.2fr_1fr] md:py-28">
          <div>
            <Kicker n="04">For callers</Kicker>
            <h2 className="display mt-6 text-[50px] md:text-[80px]">Your reputation, on-chain. Your fee, every trade.</h2>
            <p className="mt-8 max-w-2xl text-[18px] leading-relaxed text-ink-soft md:text-[20px]">
              Every call writes to your CallerProfile on Solana: wins, losses, admin-settled. No screenshots, no deleted tweets.
              Fees build up in a vault only your PDA can sign for; you get 80% and withdraw anytime.
            </p>
            <Link href="/new" className="press mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[16px] font-semibold text-paper">
              Make a call <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
          {top ? <TopCaller rec={top} since={Number.isFinite(topSince) ? topSince : null} /> : <div className="h-80 rounded-[32px] bg-ink/90" />}
        </div>
      </section>

      {/* (05) Settlement + traction */}
      <section className="bg-ink text-paper">
        <div className="wrap pt-24 pb-20 text-center md:pt-32">
          <Kicker n="05" className="text-paper/60">
            Settlement
          </Kicker>
          <h2 className="display tighten mx-auto mt-8 max-w-5xl text-[64px] md:text-[150px] lg:text-[180px]">No opinions at expiry.</h2>
          <p className="mx-auto mt-10 max-w-3xl text-[17px] leading-relaxed text-paper/70 md:text-[20px]">
            Calls resolve from the Pyth SOL/USD and BTC/USD feed accounts, read inside a fixed window after expiry (SOL 75 s, BTC
            150 s). Ties go to NO. If no price lands in time, anyone settles it later from the first Pyth price after expiry,
            proven on-chain. There is no admin override.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {["SOL/USD · updates ~40s", "BTC/USD · updates ~60-100s", "VerificationLevel::Full"].map((t) => (
              <span key={t} className="flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 font-mono text-[13px]">
                <span className="h-2 w-2 rounded-full bg-paper" aria-hidden />
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className="border-t border-white/15">
          <div className="wrap grid grid-cols-2 md:grid-cols-4">
            {[
              { v: totals?.traders.total, f: whole, l: "unique wallets" },
              { v: totals?.trades, f: whole, l: "trades" },
              { v: totals?.volumeUsdc, f: compact, l: "mUSDC volume" },
              { v: totals?.creatorFeesUsdc, f: compact, l: "mUSDC fees to callers" },
            ].map((s, i) => (
              <div key={s.l} className={`border-white/15 px-2 py-10 md:px-8 ${i % 2 === 0 ? "border-r" : ""} ${i < 2 ? "border-b md:border-b-0" : ""} md:border-r`}>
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

      {/* Footer CTA */}
    </>
  );
}
