"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletChip } from "@/wallet/WalletChip";
import { useActiveWallet } from "@/wallet/WalletContext";
import { ArrowRight, ArrowUpRight, Close, Logo } from "./ui";

const LINKS = [
  { href: "/#live", label: "Live calls" },
  { href: "/#how", label: "How it works" },
  { href: "/callers", label: "Callers" },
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

/**
 * Devnet banner (always visible) and the nav under it. The nav hides while
 * scrolling down, comes back on scroll up, and blurs once the page moves.
 */
export function SiteChrome() {
  const path = usePathname();
  const landing = path === "/";
  const dark = path.startsWith("/stats");
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    const on = () => {
      const y = window.scrollY;
      const prev = last.current;
      last.current = y;
      setScrolled(y > 80);
      if (y > 160 && y > prev + 4) setHidden(true);
      else if (y < prev - 4 || y <= 160) setHidden(false);
    };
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
        className={`pointer-events-auto relative border-b transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] ${tone} ${blur} ${
          hidden && !menu ? "-translate-y-full" : ""
        }`}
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
              {[{ href: "/new", label: "Make a call" }, ...LINKS].map((l) => (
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

export function SiteFooter() {
  const path = usePathname();
  const dark = path.startsWith("/stats");
  return (
    <footer className={dark ? "bg-ink text-paper" : "bg-paper text-ink"}>
      <div className="wrap border-t border-current/20 py-8">
        <div className="flex flex-col justify-between gap-4 font-mono text-[13px] sm:flex-row">
          <p>crier — built on pm-AMM + Pyth · Solana devnet</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-6">
            <a href="https://github.com/dharumahendra/crier#readme" target="_blank" rel="noreferrer" className="hover:underline">
              Docs
            </a>
            <a href="https://github.com/dharumahendra/crier" target="_blank" rel="noreferrer" className="hover:underline">
              GitHub
            </a>
            <a href="https://github.com/sparkfun-labs/pm-amm" target="_blank" rel="noreferrer" className="hover:underline">
              pm-AMM
            </a>
            <Link href="/stats#methodology" className="hover:underline">
              Methodology
            </Link>
          </nav>
        </div>
        <p className="mt-6 max-w-3xl text-xs leading-relaxed opacity-60" data-testid="disclaimer">
          Crier runs on Solana devnet with test tokens (mUSDC) that have no value. It is a hackathon prototype, not financial
          advice, and not available for real-money trading. Binary bets on prices are regulated or illegal in many places,
          including the US and Indonesia. Markets are pm-AMM pools; outcomes are settled from Pyth price accounts on-chain.
        </p>
      </div>
    </footer>
  );
}
