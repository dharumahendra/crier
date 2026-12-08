"use client";
import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { CallView } from "@crier/core";
import { callerName } from "@/components/CallRow";
import { hms, usd } from "@/components/format";
import { ArrowUpRight, Star } from "@/components/ui";
import type { LivePrice } from "@/components/hooks";
import type { CallerRow } from "@/lib/season";
import { initials, sparkPath, type Point } from "./data";

const pctOf = (p: number) => `${Math.round(p * 100)}%`;
const day = (ts: number) =>
  new Date(ts * 1000)
    .toLocaleString("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
    .replace(",", "");

/** Cards sit on a shallow arch: outer ones higher and taller, inner ones lower. */
const ARCH = [
  { lift: 0, h: 256 },
  { lift: 17, h: 221 },
  { lift: 32, h: 192 },
  { lift: 40, h: 176 },
  { lift: 40, h: 176 },
  { lift: 32, h: 192 },
  { lift: 17, h: 221 },
  { lift: 0, h: 256 },
];

function Card({
  i,
  className,
  href,
  children,
  label,
}: {
  i: number;
  className: string;
  href?: string;
  children: ReactNode;
  label?: string;
}) {
  const style = {
    "--lift": `${ARCH[i].lift}px`,
    height: ARCH[i].h,
    animationDelay: `${380 + Math.abs(i - 3.5) * 90}ms`,
  } as CSSProperties;
  const cls = `hero-card relative flex w-[164px] shrink-0 snap-center flex-col overflow-hidden rounded-[22px] p-4 ${className}`;
  return href ? (
    <Link href={href} aria-label={label} className={cls} style={style}>
      {children}
    </Link>
  ) : (
    <div className={cls} style={style}>
      {children}
    </div>
  );
}

const tag = "font-mono text-[10px] tracking-[0.16em] uppercase";

export interface HeroProps {
  featured: CallView | null;
  second: CallView | null;
  settled: CallView | null;
  next: CallView | null;
  quote: { text: string; caller: string; call: string } | null;
  season: { id: string; top: CallerRow | null };
  btc: LivePrice | null;
  btcHistory?: Point[];
  traders: number | null;
  now: number;
}

const RAIL_GAP = 18;

/**
 * The card rail scrolls sideways at every width: touch and trackpads natively, a mouse by
 * dragging. The cards are rendered three times and the rail jumps by one set when it nears
 * either end, so it never runs out. A drag that moved the rail does not count as a click.
 */
function useDragRail() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () =>
      ((el.firstElementChild?.firstElementChild as HTMLElement | null)
        ?.offsetWidth ?? 0) + RAIL_GAP;
    el.scrollLeft = set() + (set() - RAIL_GAP - el.clientWidth) / 2;
    let start: { x: number; left: number } | null = null;
    const wrap = () => {
      const w = set();
      if (w <= RAIL_GAP) return;
      const shift =
        el.scrollLeft < w * 0.5 ? w : el.scrollLeft > w * 1.5 ? -w : 0;
      if (!shift) return;
      el.scrollLeft += shift;
      if (start) start.left += shift;
    };
    let moved = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      start = { x: e.clientX, left: el.scrollLeft };
      moved = false;
    };
    const move = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) {
        moved = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.dragging = "1";
      }
      el.scrollLeft = start.left - dx;
    };
    const up = (e: PointerEvent) => {
      if (!start) return;
      start = null;
      if (el.hasPointerCapture(e.pointerId))
        el.releasePointerCapture(e.pointerId);
      delete el.dataset.dragging;
    };
    const click = (e: MouseEvent) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    };
    const noGhost = (e: DragEvent) => e.preventDefault(); // links and images would start a native drag
    el.addEventListener("scroll", wrap, { passive: true });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    el.addEventListener("dragstart", noGhost);
    return () => {
      el.removeEventListener("scroll", wrap);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
      el.removeEventListener("dragstart", noGhost);
    };
  }, []);
  return ref;
}

export function Hero({
  featured,
  second,
  settled,
  next,
  quote,
  season,
  btc,
  btcHistory,
  traders,
  now,
}: HeroProps) {
  const rail = useDragRail();
  const spark = btcHistory ? sparkPath(btcHistory.slice(-60), 120, 46) : null;
  const yes = featured?.yesPrice ?? 0.5;
  const win = settled
    ? settled.outcome === "yes"
      ? settled.initialPriceBps / 10_000
      : 1 - settled.initialPriceBps / 10_000
    : null;
  const span = next ? Math.max(1, next.endTs - next.createdTs) : 1;

  // Rendered three times in the rail; see useDragRail.
  const cards = (
    <>
      <Card
        i={0}
        className="bg-accent text-ink"
        href={featured ? `/c/${featured.address}` : "/new"}
        label={featured?.headline ?? "Make a call"}
      >
        <p className={`${tag} text-right font-bold`}>
          {featured ? `${featured.asset} / USD` : "Your call"}
        </p>
        <p
          className={`display mt-auto leading-none tracking-[-0.07em] ${!featured || usd(featured.target).length <= 5 ? "text-[48px]" : usd(featured.target).length <= 6 ? "text-[38px]" : "text-[30px]"}`}
        >
          {featured ? usd(featured.target) : "$???"}
        </p>
        <p className={`${tag} mt-3 font-bold`} suppressHydrationWarning>
          {featured
            ? `${featured.direction} · ${day(featured.endTs)}`
            : "Above · by Friday"}
        </p>
      </Card>
      <Card
        i={1}
        className="bg-char text-paper"
        href={second ? `/c/${second.address}` : "/#live"}
        label={second?.headline}
      >
        {second ? (
          <>
            <p className="flex items-center gap-2 font-mono text-[11px] text-paper/70">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-accent text-[10px] font-bold text-ink">
                {initials(callerName(second.caller))}
              </span>
              <span className="truncate">{callerName(second.caller)}</span>
            </p>
            <p className="display mt-auto text-[21px] leading-[1.05] tracking-[-0.05em]">
              {second.headline}
            </p>
            <div className="mt-5 flex h-[5px] gap-1">
              <span
                className="bar rounded-full bg-accent"
                style={{ width: `${(second.yesPrice ?? 0.5) * 100}%` }}
              />
              <span
                className="bar rounded-full bg-fade"
                style={{ width: `${(1 - (second.yesPrice ?? 0.5)) * 100}%` }}
              />
            </div>
            <p className="mt-2 flex justify-between font-mono text-[10px] text-paper/70">
              <span className="text-accent">
                ↑ {pctOf(second.yesPrice ?? 0.5)}
              </span>
              <span>↓ {pctOf(1 - (second.yesPrice ?? 0.5))}</span>
            </p>
          </>
        ) : (
          <p className="display mt-auto text-[22px] leading-[1.05]">
            Calls show up here live.
          </p>
        )}
      </Card>
      <Card
        i={2}
        className="bg-paper text-ink"
        href="/new"
        label="Make a BTC call"
      >
        <p className={`${tag} text-muted`}>BTC / USD · live</p>
        <p
          className="display mt-2 text-[28px] tracking-[-0.05em]"
          suppressHydrationWarning
        >
          {btc ? usd(btc.price) : "…"}
        </p>
        <svg
          viewBox="-2 -6 128 58"
          className="mt-auto h-[52px] w-full"
          aria-hidden
        >
          {spark && (
            <>
              <path
                d={spark.d}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
              <circle
                cx={spark.end.x}
                cy={spark.end.y}
                r={4}
                className="fill-accent"
              />
            </>
          )}
        </svg>
        <p className={`${tag} mt-2 text-muted`} suppressHydrationWarning>
          Pyth · {btc ? `${Math.max(0, now - btc.publishTime)}s ago` : "…"}
        </p>
      </Card>
      <Card
        i={3}
        className="bg-fade text-ink"
        href={quote ? `/c/${quote.call}` : "/new"}
        label={quote ? "Read this call" : "Make a call"}
      >
        <span className="font-serif text-[34px] leading-none">“</span>
        <p className="mt-auto line-clamp-4 font-serif text-[19px] leading-[1.1] italic">
          {quote ? quote.text : "One sentence. One signature. Your call."}
        </p>
        <p className="mt-3 truncate font-mono text-[10px] tracking-[0.1em]">
          — {quote ? callerName(quote.caller) : "how calls start"}
        </p>
      </Card>
      <Card
        i={4}
        className="bg-char text-paper"
        href={settled ? `/c/${settled.address}` : "/#settlement"}
        label={settled?.headline ?? "How calls settle"}
      >
        <p className={`${tag} flex items-center gap-1.5 font-bold`}>
          <span className="h-2 w-2 rounded-full bg-[#3ddc97]" aria-hidden />
          <span className="text-[#3ddc97]">
            {settled
              ? `Settled · ${settled.outcome === "yes" ? "Back won" : "Fade won"}`
              : "Settled by Pyth"}
          </span>
        </p>
        <p className="display mt-auto text-[44px] leading-none tracking-[-0.06em] text-[#3ddc97]">
          {win ? `+${(1 / Math.max(win, 0.01)).toFixed(1)}×` : "1st"}
        </p>
        <p className={`${tag} mt-3 leading-relaxed text-paper/60`}>
          {settled
            ? `${settled.headline} · winners' payoff at open`
            : "Pyth price after the deadline"}
        </p>
      </Card>
      <Card
        i={5}
        className="bg-accent text-ink"
        href={season.top ? `/u/${season.top.caller}` : "/season"}
        label="Season standings"
      >
        <p className={`${tag} font-bold`}>
          Season {season.id.slice(5).replace("-", "/")}
        </p>
        <span className="relative mx-auto my-auto grid h-[86px] w-[86px] place-items-center">
          <Star
            spikes={12}
            className="spin-slow absolute inset-0 h-full w-full text-ink"
          />
          <span className="display relative text-[28px] text-accent">#1</span>
        </span>
        <p className="truncate text-[14px] font-bold">
          {season.top ? callerName(season.top.caller) : "Could be you"}
        </p>
        <p className={`${tag} text-ink/70`}>
          {season.top
            ? `Edge ${season.top.edgePts >= 0 ? "+" : "−"}${Math.abs(season.top.edgePts).toFixed(1)} pts`
            : "3 settled calls to rank"}
        </p>
      </Card>
      <Card i={6} className="bg-paper text-ink">
        <p className="display text-left text-[22px] leading-[1.02] tracking-[-0.05em]">
          Back it or fade it?
        </p>
        <div className="mt-auto flex flex-col gap-2">
          <Link
            href={featured ? `/c/${featured.address}?side=yes` : "/#live"}
            className="press rounded-full bg-accent py-2.5 text-center text-[14px] font-semibold text-ink hover:bg-accent-deep"
          >
            ↑ Back {pctOf(yes)}
          </Link>
          <Link
            href={featured ? `/c/${featured.address}?side=no` : "/#live"}
            className="press rounded-full bg-fade py-2.5 text-center text-[14px] font-semibold text-ink hover:brightness-95"
          >
            ↓ Fade {pctOf(1 - yes)}
          </Link>
        </div>
      </Card>
      <Card
        i={7}
        className="border border-white/10 bg-char text-paper"
        href={next ? `/c/${next.address}` : "/#live"}
        label={next ? `${next.headline}: settles soon` : "Live calls"}
      >
        <p className={`${tag} text-paper/60`}>Settles in</p>
        <p
          className="display mt-auto text-[38px] leading-none tracking-[-0.06em]"
          suppressHydrationWarning
        >
          {next ? hms(next.endTs, now) : "—"}
        </p>
        <div className="mt-4 h-[5px] rounded-full bg-white/15">
          <span
            className="bar block h-full rounded-full bg-accent"
            style={{
              width: `${next ? (Math.max(0, next.endTs - now) / span) * 100 : 0}%`,
            }}
          />
        </div>
      </Card>
    </>
  );

  return (
    <section
      className="relative overflow-hidden bg-ink text-paper"
      aria-labelledby="hero-title"
    >
      <div className="wrap relative pt-10 text-center md:pt-12">
        <p className="rise-in mx-auto inline-flex items-center gap-2 rounded-full bg-fade px-4 py-1.5 text-[13px] font-semibold text-ink md:text-[14px]">
          <Star className="spin-slow h-3.5 w-3.5" />
          {traders
            ? `${traders.toLocaleString("en-US")} traders calling SOL & BTC on devnet`
            : "Calling SOL & BTC on Solana devnet"}
        </p>
        <h1
          id="hero-title"
          className="display mt-6 text-[clamp(48px,6.6vw,96px)] leading-[0.95] tracking-[-0.06em]"
        >
          <span className="rise-in block" style={{ animationDelay: "80ms" }}>
            Call the price.
          </span>
          <span
            className="rise-in relative inline-block"
            style={{ animationDelay: "180ms" }}
          >
            <span
              aria-hidden
              className="absolute top-1/2 -left-[1.1em] hidden -translate-y-1/2 font-sans text-[0.5em] font-light tracking-normal text-paper/80 md:block"
            >
              {"//"}
            </span>
            Let them back it.
            <span
              aria-hidden
              className="hand absolute -top-[0.3em] -right-[3.1em] hidden -rotate-6 text-[0.34em] leading-[1.05] tracking-normal text-paper/90 md:block"
            >
              your word,
              <br />
              on-chain
            </span>
          </span>
        </h1>
        <p
          className="rise-in mx-auto mt-6 max-w-[620px] text-[16px] leading-relaxed text-paper/70 md:text-[18px]"
          style={{ animationDelay: "260ms" }}
        >
          Say where SOL or BTC goes in one sentence. It becomes a market — the
          crowd Backs or Fades, Pyth settles it, and you earn on every trade.
        </p>
        <svg
          aria-hidden
          viewBox="0 0 120 110"
          className="absolute right-[24%] bottom-[-92px] hidden h-[100px] w-[110px] text-paper/80 lg:block"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <path
            className="scribble"
            d="M96 4c14 30 2 66-38 88M58 92l14-2M58 92l2-14"
          />
        </svg>
      </div>

      {/* Card rail: opens centred, scrolls sideways (swipe, trackpad or drag). */}
      <div
        ref={rail}
        aria-label="Highlights, scroll sideways"
        className="no-scrollbar relative mt-10 cursor-grab touch-pan-x touch-pan-y overflow-x-auto overscroll-x-contain select-none max-md:snap-x max-md:snap-mandatory data-[dragging]:cursor-grabbing"
      >
        <div className="flex w-max gap-[18px] pb-12">
          {[0, 1, 2].map((copy) => (
            <div
              key={copy}
              className="flex shrink-0 gap-[18px]"
              aria-hidden={copy !== 1 || undefined}
              inert={copy !== 1 || undefined}
            >
              {cards}
            </div>
          ))}
        </div>
      </div>

      <div className="wrap relative flex items-center justify-center gap-6 pb-14 md:pb-16">
        <p
          aria-hidden
          className="hand hidden -rotate-6 text-left text-[26px] text-paper/85 sm:block"
        >
          it&rsquo;s free —
          <br />
          it&rsquo;s devnet
        </p>
        <svg
          aria-hidden
          viewBox="0 0 90 30"
          className="hidden h-[30px] w-[90px] text-paper/80 sm:block"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <path
            className="scribble"
            d="M2 26C24 4 52 0 84 10M84 10l-12-8M84 10l-10 10"
          />
        </svg>
        <Link
          href="/new"
          className="press group inline-flex items-center gap-5 rounded-full bg-accent py-2 pr-2 pl-8 text-[20px] font-semibold text-ink hover:bg-accent-deep"
        >
          Make a call
          <span className="grid h-12 w-12 place-items-center rounded-full bg-ink text-paper transition-transform duration-500 group-hover:rotate-45">
            <ArrowUpRight className="h-5 w-5" />
          </span>
        </Link>
      </div>
    </section>
  );
}
