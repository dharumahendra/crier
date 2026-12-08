"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletChip } from "@/wallet/WalletChip";
import { useActiveWallet } from "@/wallet/WalletContext";
import { ArrowUpRight, Close, Icon, Logo, Star } from "./ui";
import { useLivePrice, useNow } from "./hooks";
import { usd } from "./format";
import { NetworkSwitch } from "./NetworkSwitch";
import { usePortfolio } from "./usePortfolio";
import { useTelegram } from "./useTelegram";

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
    <button type="button" disabled={funding || !w.publicKey} onClick={() => void w.topUp()} className="shrink-0 whitespace-nowrap text-accent hover:underline disabled:opacity-60">
      {funding ? (
        "Sending test funds…"
      ) : (
        <>
          <span className="hidden sm:inline">Get 1,000 test mUSDC →</span>
          <span className="sm:hidden">Get mUSDC →</span>
        </>
      )}
    </button>
  );
}

function MakeCallButton({ className = "", full = false }: { className?: string; full?: boolean }) {
  return (
    <Link
      href="/new"
      className={`press group items-center justify-between gap-3 rounded-full bg-accent py-1.5 pr-1.5 pl-5 text-[17px] font-semibold text-ink hover:bg-accent-deep ${full ? "flex h-14 w-full text-[19px]" : "flex h-12"} ${className}`}
    >
      Make a call
      <span className={`grid place-items-center rounded-full bg-ink text-paper transition-transform duration-500 group-hover:rotate-45 ${full ? "h-11 w-11" : "h-9 w-9"}`}>
        <ArrowUpRight className="h-4 w-4" />
      </span>
    </Link>
  );
}

const BANNER_KEY = "crier:devnet-banner-closed";

const isActive = (path: string, href: string) => !href.startsWith("/#") && path.startsWith(href);

/**
 * Devnet banner (z:50, always) and the nav bar (z:40), pinned to the top. The bar
 * tightens (padding 18→12) and gains its bottom border once the page scrolls past
 * 80px. Below 1024px the links move into a full-screen menu (z:70).
 */
export function SiteChrome() {
  const path = usePathname();
  // The stats page is dark at every width.
  // Pages 04, 05, 07 and 08 run on ink, and so does their navbar; so does the landing, whose hero is ink.
  const dark = path === "/" || path.startsWith("/stats") || path.startsWith("/me") || path.startsWith("/u/") || path.startsWith("/callers");
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  const claimable = usePortfolio(30_000).totals?.claimable ?? 0;
  // Devnet banner: slides up while scrolling down, back down on any scroll up.
  // Closing it lasts for this browser session; the DEVNET pill and the footer disclaimer stay.
  const [bannerAway, setBannerAway] = useState(false);
  const [bannerClosed, setBannerClosed] = useState(false);
  useEffect(() => setBannerClosed(sessionStorage.getItem(BANNER_KEY) === "1"), []);

  useEffect(() => {
    // Direction comes from the user's own input (wheel, finger, keys), not from scrollY:
    // scroll anchoring moves scrollY on its own when content above the fold changes height.
    const away = (v: boolean) => (v && window.scrollY <= 40 ? undefined : setBannerAway(v));
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > 80);
      if (y <= 8) setBannerAway(false);
    };
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX) || Math.abs(e.deltaY) < 2) return;
      away(e.deltaY > 0);
    };
    let touchY: number | null = null;
    const touchStart = (e: TouchEvent) => (touchY = e.touches[0]?.clientY ?? null);
    const touchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (touchY === null || y === undefined || Math.abs(y - touchY) < 12) return;
      away(y < touchY); // finger moving up scrolls the page down
      touchY = y;
    };
    const key = (e: KeyboardEvent) => {
      if (["ArrowDown", "PageDown", "End", " "].includes(e.key)) away(true);
      else if (["ArrowUp", "PageUp", "Home"].includes(e.key)) away(false);
    };
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: true });
    window.addEventListener("keydown", key);    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("keydown", key);
    };
  }, []);
  const bannerShown = !bannerClosed && !bannerAway;
  useEffect(() => setMenu(false), [path]);
  // The open menu locks the page behind it.
  useEffect(() => {
    if (!menu) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const tone = dark ? "bg-ink text-paper" : "bg-paper text-ink";
  const edge = scrolled ? (dark ? "border-white/15" : "border-rule") : "border-transparent";

  return (
    <>
      {!bannerClosed && (
      <div
        role="note"
        data-testid="devnet-banner"
        aria-hidden={bannerAway || undefined}
        className={`sticky top-0 z-50 bg-ink font-mono text-[12px] tracking-[0.04em] text-paper transition-transform duration-300 ease-out motion-reduce:transition-none sm:text-[13px] ${bannerAway ? "-translate-y-full" : "translate-y-0"}`}
      >
        <div className="wrap flex h-8 items-center justify-between gap-4">
          <span className="flex min-w-0 items-center gap-2 truncate">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-paper" />
            <span className="sm:hidden">
              <span className="uppercase">devnet</span> · not real money
            </span>
            <span className="hidden sm:inline">
              <span className="uppercase">devnet only</span> — mUSDC has no real value. Not financial advice.
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <FundsLink />
            <button
              type="button"
              aria-label="Close the devnet notice"
              data-testid="devnet-banner-close"
              onClick={() => {
                sessionStorage.setItem(BANNER_KEY, "1");
                setBannerClosed(true);
              }}
              className="-mr-1.5 grid h-7 w-7 place-items-center rounded-full text-paper/70 hover:bg-white/10 hover:text-paper"
            >
              <Close className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      </div>
      )}
      <header
        className={`sticky z-40 border-b transition-[top,border-color,background-color] duration-300 ease-out motion-reduce:transition-none ${bannerShown ? "top-8" : "top-0"} ${tone} ${edge}`}
      >
        <div className={`wrap flex items-center justify-between gap-4 transition-[padding] duration-200 ${scrolled ? "py-2 lg:py-3" : "py-3 lg:py-[18px]"}`}>
          <div className="flex items-center gap-12 xl:gap-16">
            <Link href="/" aria-label="Crier home" className="shrink-0">
              <Logo />
            </Link>
            <nav aria-label="Main" className="hidden items-center gap-9 text-[16px] lg:flex">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} aria-current={isActive(path, l.href) ? "page" : undefined} className="nav-link">
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2.5">
            <NetworkSwitch className="hidden lg:block" />
            <WalletChip dark={dark} compact="below-lg" />

            <MakeCallButton className="hidden lg:flex" />
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
              className={`grid h-12 w-12 place-items-center rounded-full lg:hidden ${dark ? "bg-paper text-ink" : "bg-ink text-paper"}`}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                <path d="M5 7h14M5 12h14M5 17h14" />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <GlobalBars />
      {menu && <MobileMenu claimable={claimable} onClose={() => setMenu(false)} />}
    </>
  );
}

/**
 * C6 global states under the navbar (z:45): wallet setting up, and the RPC
 * busy bar when the chain snapshot stops refreshing.
 */
function GlobalBars() {
  const w = useActiveWallet();
  const [rpcDown, setRpcDown] = useState(false);
  useEffect(() => {
    let fails = 0;
    const on = (e: Event) => {
      const ok = (e as CustomEvent<{ ok: boolean }>).detail.ok;
      fails = ok ? 0 : fails + 1;
      setRpcDown(fails >= 2); // one miss is noise; two in a row is a busy RPC
    };
    window.addEventListener("crier:rpc", on);
    return () => window.removeEventListener("crier:rpc", on);
  }, []);
  const settingUp = w.signer.kind !== "pending" && !!w.publicKey && (w.status === "loading" || w.status === "funding") && !w.balances;
  if (!settingUp && !rpcDown) return null;
  return (
    <div className="relative z-[45]">
      {settingUp && (
        <div role="status" className="drop-in bg-paper-deep" data-testid="bar-setting-up">
          <p className="wrap flex items-center gap-3 py-2.5 text-[15px] font-medium">
            <Icon name="spinner" className="h-4 w-4 shrink-0" />
            {w.status === "funding" ? "Getting test funds… this takes a few seconds on devnet." : "Setting up your wallet… this takes a few seconds on devnet."}
          </p>
        </div>
      )}
      {rpcDown && (
        <div role="alert" className="drop-in bg-fade text-ink" data-testid="bar-rpc-busy">
          <div className="wrap flex flex-wrap items-center gap-3 py-2.5 text-[15px] font-medium">
            <Icon name="wifiOff" className="h-5 w-5 shrink-0" />
            <span className="flex-1">Devnet RPC is busy. Prices may be stale — we’ll keep retrying.</span>
            <button type="button" onClick={() => window.dispatchEvent(new Event("crier:rpc-retry"))} className="press min-h-10 rounded-full border-2 border-ink px-4 text-[14px] font-semibold hover:bg-ink hover:text-paper">
              Retry now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const MENU_LINKS = [...LINKS, { href: "/me", label: "Portfolio" }];

/** C3 mobile menu: full-screen ink (z:70), numbered links, network row and Make a call at the bottom. */
function MobileMenu({ claimable, onClose }: { claimable: number; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <div role="dialog" aria-modal="true" aria-label="Menu" className="curtain-in fixed inset-0 z-[70] flex flex-col bg-ink text-paper lg:hidden">
      <div className="bg-ink font-mono text-[12px] tracking-[0.04em]">
        <div className="wrap flex h-8 items-center justify-between gap-4">
          <span className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-2 rounded-full bg-paper" />
            <span className="uppercase">devnet</span> · not real money
          </span>
          <FundsLink />
        </div>
      </div>
      <div className="wrap flex items-center justify-between border-b border-white/15 py-3">
        <Link href="/" aria-label="Crier home" onClick={onClose}>
          <Logo />
        </Link>
        <div className="flex items-center gap-2.5">
          <WalletChip dark compact />
          <button ref={closeRef} type="button" aria-label="Close menu" onClick={onClose} className="grid h-12 w-12 place-items-center rounded-full bg-paper text-ink">
            <Close className="h-6 w-6" />
          </button>
        </div>
      </div>
      <nav aria-label="Menu" className="wrap flex-1 overflow-y-auto pt-2">
        <ul>
          {MENU_LINKS.map((l, i) => (
            <li key={l.href} className="link-up border-b border-white/15" style={{ ["--i" as string]: i }}>
              <Link href={l.href} onClick={onClose} className="flex min-h-[64px] items-center gap-4 py-3">
                <span className="num w-6 text-[12px] text-paper/50">0{i + 1}</span>
                <span className="display text-[38px]">{l.label}</span>
                {l.href === "/season" && (
                  <span className="rounded-md bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.1em] text-ink">NEW</span>
                )}
                {l.href === "/me" && claimable > 0 && (
                  <span className="num rounded-full bg-ok px-2.5 py-0.5 text-[12px] font-bold">{claimable} to claim</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="wrap space-y-3 pt-4 pb-6">
        <NetworkSwitch variant="row" />
        <MakeCallButton full />
      </div>
    </div>
  );
}

type FooterLink = { label: string; href: string; external?: boolean };
const FOOTER_COLS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Live calls", href: "/#live" },
      { label: "Make a call", href: "/new" },
      { label: "Callers", href: "/callers" },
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
];

/** Community column: Telegram only when the bot is configured. */
function useCommunityLinks(): FooterLink[] {
  const bot = useTelegram().state?.bot;
  return [
    ...(bot ? [{ label: "Telegram", href: `https://t.me/${bot}`, external: true }] : []),
    { label: "GitHub", href: "https://github.com/dharumahendra/crier", external: true },
  ];
}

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
    <div ref={ref} className="w-full self-start rounded-2xl bg-char p-5 font-mono text-[12px] sm:max-w-[260px] lg:w-[240px]">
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
  const community = useCommunityLinks();
  const cols = [...FOOTER_COLS, { title: "Community", links: community }];
  return (
    <footer className="bg-ink text-paper">
      <div className="wrap pt-20 pb-8 md:pt-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))_auto] lg:gap-8">
          <div>
            <p className="flex items-center gap-2 font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden /> Say it out loud
            </p>
            <p className="display mt-5 text-[44px]">
              Got a call?
              <br />
              Put it on-chain.
            </p>
            <Link
              href="/new"
              className="press group mt-6 inline-flex items-center gap-4 rounded-full bg-accent py-1.5 pr-1.5 pl-5 text-[16px] font-semibold text-ink hover:bg-accent-deep"
            >
              Make a call
              <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-paper transition-transform duration-500 group-hover:rotate-45">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:contents">
            {cols.map((col) => (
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

        <div aria-hidden className="relative mx-auto mt-16 flex w-fit items-center md:mt-24">
          <span className="display text-[clamp(110px,25vw,380px)] leading-[0.8] tracking-[-0.075em]">crier</span>
          <Star spikes={12} className="spin-slow ml-[0.5vw] h-[clamp(40px,8vw,120px)] w-[clamp(40px,8vw,120px)] self-center text-accent" />
        </div>

        <p className="mt-12 max-w-3xl text-[12px] leading-relaxed text-paper/45" data-testid="disclaimer">
          Crier runs on Solana devnet with test tokens (mUSDC) that have no value. It is a hackathon prototype, not financial advice,
          and not available for real-money trading. Binary bets on prices are regulated or illegal in many places, including the US
          and Indonesia.
        </p>
        <div className="mt-6 flex flex-col gap-4 border-t border-white/15 pt-6 font-mono text-[12px] tracking-[0.12em] uppercase sm:flex-row sm:items-center sm:justify-between">
          <p className="text-paper/60">
            © 2026 Crier · built on{" "}
            <a href="https://github.com/sparkfun-labs/pm-amm" target="_blank" rel="noreferrer" className="hover:text-paper">
              pm-AMM
            </a>{" "}
            +{" "}
            <a href="https://pyth.network" target="_blank" rel="noreferrer" className="hover:text-paper">
              Pyth
            </a>
          </p>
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