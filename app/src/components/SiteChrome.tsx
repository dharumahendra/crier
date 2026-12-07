"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletChip } from "@/wallet/WalletChip";
import { useActiveWallet } from "@/wallet/WalletContext";
import { ArrowRight, ArrowUpRight, Close, Logo, Star } from "./ui";
import { useLivePrice, useNow } from "./hooks";
import { usd } from "./format";
import { NetworkSwitch } from "./NetworkSwitch";

const LINKS = [
  { href: "/#live", label: "Live calls" },
  { href: "/#how", label: "How it works" },
  { href: "/callers", label: "Callers" },
  { href: "/season", label: "Season" },
  { href: "/stats", label: "Stats" },
];

function FundsLink() {
  const w = useActiveWallet();
  const funding = w.status === "funding";
  return (
    <button
      type="button"
      disabled={funding || !w.publicKey}
      onClick={() => void w.topUp()}
      className="hidden whitespace-nowrap text-accent hover:underline disabled:opacity-60 sm:inline"
    >
      {funding ? "Sending test funds…" : "Get 1,000 test mUSDC →"}
    </button>
  );
}

/** Devnet banner and nav, both pinned to the top; the nav blurs once the page moves. */
export function SiteChrome() {
  const path = usePathname();
  const landing = path === "/";
  const dark = path.startsWith("/stats");
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 24);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setMenu(false), [path]);

  // Landing is dark from md up (the mobile landing is light); stats is dark everywhere.
  const tone = dark
    ? "bg-ink text-paper border-white/15"
    : landing
      ? "bg-paper text-ink border-rule md:bg-ink md:text-paper md:border-white/15"
      : "bg-paper text-ink border-rule";
  const blur = scrolled ? (dark ? "bg-ink/85 backdrop-blur-md" : landing ? "bg-paper/85 md:bg-ink/85 backdrop-blur-md" : "bg-paper/85 backdrop-blur-md") : "";

  return (
    <div className="pointer-events-none sticky top-0 z-50">
      <div
        role="note"
        data-testid="devnet-banner"
        className="pointer-events-auto relative z-10 bg-ink font-mono text-[11px] text-paper sm:text-xs"
      >
        <div className="wrap flex h-8 items-center justify-between gap-4">
          <span className="flex items-center gap-2 truncate">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-paper" />
            <span className="uppercase sm:hidden">devnet · test mUSDC only</span>
            <span className="hidden sm:inline">
              <span className="uppercase">devnet only</span> — mUSDC has no real value. Not financial advice.
            </span>
          </span>
          <FundsLink />
        </div>
      </div>
      <header
        className={`pointer-events-auto relative border-b transition-colors ${tone} ${blur}`}
      >
        <div className="wrap flex h-16 items-center justify-between gap-4 md:h-[72px]">
          <Link href="/" aria-label="Crier home" className="shrink-0">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-8 text-[15px] lg:flex">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="opacity-90 hover:opacity-100 hover:underline hover:underline-offset-4">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <NetworkSwitch className="hidden xl:block" />
            <WalletChip tone={dark || landing ? "auto-dark" : "light"} landing={landing} dark={dark} />
            <Link
              href="/new"
              className="press group hidden items-center gap-2 rounded-full bg-accent py-1.5 pr-1.5 pl-4 text-[15px] font-medium text-ink hover:bg-accent-deep sm:flex"
            >
              Make a call
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform group-hover:rotate-45">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
            <button
              type="button"
              aria-label={menu ? "Close menu" : "Open menu"}
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
              className="grid h-10 w-10 place-items-center rounded-full border border-current/30 lg:hidden"
            >
              {menu ? (
                <Close className="h-5 w-5" />
              ) : (
                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <path d="M4 8h16M4 16h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
        {menu && (
          <nav aria-label="Menu" className="drop-in border-t border-current/15 lg:hidden">
            <ul className="wrap flex flex-col py-3">
              {[{ href: "/new", label: "Make a call" }, ...LINKS, { href: "/me", label: "Portfolio" }].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="flex items-center justify-between py-3 display text-3xl" onClick={() => setMenu(false)}>
                    {l.label}
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
    </div>
  );
}

const FOOTER_COLS: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Live calls", href: "/#live" },
      { label: "Make a call", href: "/new" },
      { label: "Callers", href: "/callers" },
      { label: "Season", href: "/season" },
      { label: "Portfolio", href: "/me" },
      { label: "Stats", href: "/stats" },
    ],
  },
  {
    title: "Learn",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Methodology", href: "/stats#methodology" },
      { label: "Docs", href: "https://github.com/dharumahendra/crier#readme", external: true },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Built with",
    links: [
      { label: "GitHub", href: "https://github.com/dharumahendra/crier", external: true },
      { label: "pm-AMM", href: "https://github.com/sparkfun-labs/pm-amm", external: true },
      { label: "Pyth", href: "https://pyth.network", external: true },
    ],
  },
];

/** Live Pyth readout; only subscribes once the footer scrolls into view. */
function FooterPrices() {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="w-full self-start rounded-2xl bg-char p-5 font-mono text-[12px] lg:max-w-[260px]">
      <p className="flex items-center gap-2 font-bold tracking-[0.12em] uppercase">
        <span aria-hidden className="h-2 w-2 rounded-full bg-accent" /> Solana devnet
      </p>
      {seen ? <PriceRows /> : <PriceRowsShell />}
    </div>
  );
}

function PriceRows() {
  const sol = useLivePrice("SOL").live;
  const btc = useLivePrice("BTC").live;
  const now = useNow();
  const latest = Math.max(sol?.publishTime ?? 0, btc?.publishTime ?? 0);
  return (
    <dl className="mt-3 space-y-2">
      <Row k="SOL/USD" v={sol ? usd(sol.price) : "…"} />
      <Row k="BTC/USD" v={btc ? usd(btc.price) : "…"} />
      <Row k="Pyth publish" v={latest ? `${Math.max(0, now - latest)}s ago` : "…"} />
    </dl>
  );
}

function PriceRowsShell() {
  return (
    <dl className="mt-3 space-y-2">
      <Row k="SOL/USD" v="…" />
      <Row k="BTC/USD" v="…" />
      <Row k="Pyth publish" v="…" />
    </dl>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-paper/50">{k}</dt>
      <dd className="num" suppressHydrationWarning>
        {v}
      </dd>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ink text-paper">
      <div className="wrap pt-20 pb-8 md:pt-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.7fr))_auto] lg:gap-8">
          <div>
            <p className="flex items-center gap-2 font-mono text-[12px] font-bold tracking-[0.12em] text-accent uppercase">
              <Star className="h-3.5 w-3.5" /> Say it out loud
            </p>
            <p className="display mt-5 text-[40px] leading-[0.98] sm:text-[48px]">
              Got a call?
              <br />
              Put it on-chain.
            </p>
            <Link
              href="/new"
              className="press group mt-8 inline-flex items-center gap-4 rounded-full bg-accent py-1.5 pr-1.5 pl-6 text-[17px] font-semibold text-ink hover:bg-accent-deep"
            >
              Make a call
              <span className="grid h-11 w-11 place-items-center rounded-full bg-ink text-paper transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-5 w-5" />
              </span>
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:contents">
            {FOOTER_COLS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="font-mono text-[12px] tracking-[0.12em] text-paper/50 uppercase">{col.title}</p>
                <ul className="mt-4 space-y-3 text-[17px]">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      {l.external ? (
                        <a href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-accent">
                          {l.label} <ArrowUpRight className="h-4 w-4" />
                        </a>
                      ) : (
                        <Link href={l.href} className="hover:text-accent">
                          {l.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <FooterPrices />
        </div>

        <div aria-hidden className="relative mx-auto mt-16 flex w-fit items-center md:mt-20">
          <span className="display text-[clamp(96px,22vw,340px)] leading-[0.8] tracking-[-0.07em]">crier</span>
          <Star className="spin-slow ml-[1vw] h-[clamp(40px,8.5vw,130px)] w-[clamp(40px,8.5vw,130px)] self-center text-accent" />
        </div>

        <p className="mt-12 max-w-3xl text-[12px] leading-relaxed text-paper/45" data-testid="disclaimer">
          Crier runs on Solana devnet with test tokens (mUSDC) that have no value. It is a hackathon prototype, not financial advice,
          and not available for real-money trading. Binary bets on prices are regulated or illegal in many places, including the US
          and Indonesia.
        </p>
        <div className="mt-6 flex flex-col gap-4 border-t border-white/15 pt-6 font-mono text-[12px] tracking-[0.12em] uppercase sm:flex-row sm:items-center sm:justify-between">
          <p className="text-paper/60">© 2026 Crier · built on pm-AMM + Pyth</p>
          <p className="text-paper/60">
            Devnet only · <span className="normal-case">mUSDC</span> has no value · Not financial advice
          </p>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="inline-flex items-center gap-2 self-start hover:text-accent sm:self-auto"
          >
            Back to top <span aria-hidden>↑</span>
          </button>
        </div>
      </div>
    </footer>
  );
}