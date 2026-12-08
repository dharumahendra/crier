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
import { CARD_MAX_W, CARD_MIN_W, RAIL_GAP, archAt, ringGeometry, ringX } from "./ring";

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

const RAIL_TOP = 12; // room for the hover lift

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
  // Size and place come from the rail slot around the card (see useRingRail).
  const style = { animationDelay: `${380 + Math.abs(i - 3.5) * 90}ms` } as CSSProperties;
  const cls = `hero-card relative flex h-full w-full flex-col overflow-hidden rounded-[22px] p-4 ${className}`;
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

/**
 * The card rail is a ring: each card exists once, and turning the rail moves every card
 * the same way while the one leaving one end comes back in at the other (out of sight,
 * see ringGeometry). Mouse and touch drag it (a vertical swipe still scrolls the page), a
 * trackpad turns it with sideways scrolling, arrow keys step it. On release it glides on
 * with the flick and settles on the rest arch. Positions are written straight to the
 * slots' styles, one frame at a time, without re-rendering React. A drag that moved the
 * rail does not count as a click.
 */
function useRingRail(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const slots = Array.from(el.children) as HTMLElement[];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let { s, w } = ringGeometry(el.clientWidth);
    let offset = 0;
    let target: number | null = null;
    let raf = 0;
    let last = 0;

    const render = () => {
      slots.forEach((slot, i) => {
        const x = ringX(i, count, offset, s);
        const { lift, h } = archAt(x / s);
        slot.style.transform = `translate3d(${x - w / 2}px, ${lift}px, 0)`;
        slot.style.width = `${w}px`;
        slot.style.height = `${h}px`;
      });
    };
    const tick = (t: number) => {
      const dt = last ? Math.min(48, t - last) : 16;
      last = t;
      if (target !== null) {
        const d = target - offset;
        if (reduce || Math.abs(d) < 0.25) {
          offset = target;
          target = null;
          const len = count * s;
          offset = ((offset % len) + len) % len; // keep the number small; same picture
        } else {
          offset += d * (1 - Math.exp(-dt / 120));
        }
      }
      render();
      raf = target !== null ? requestAnimationFrame(tick) : 0;
      if (!raf) last = 0;
    };
    const glideTo = (to: number) => {
      target = to;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const halt = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      target = null;
    };
    // Rest positions are whole slots: the arch is then symmetric, as designed.
    const settle = (velocity = 0) => {
      const fling = Math.max(-3 * s, Math.min(3 * s, velocity * 280));
      glideTo(Math.round((offset + fling) / s) * s);
    };

    let drag: { id: number; x0: number; x: number; t: number; v: number; moved: boolean } | null = null;
    let swallowClick = false;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      halt();
      drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, t: e.timeStamp, v: 0, moved: false };
      swallowClick = false;
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved) {
        if (Math.abs(e.clientX - drag.x0) < 6) return;
        drag.moved = true;
        swallowClick = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.dragging = "1";
      }
      const dx = e.clientX - drag.x;
      const dt = Math.max(1, e.timeStamp - drag.t);
      offset -= dx;
      drag.v = 0.7 * (-dx / dt) + 0.3 * drag.v;
      drag.x = e.clientX;
      drag.t = e.timeStamp;
      render();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      delete el.dataset.dragging;
      // A finger that stopped before lifting carries no fling.
      if (d.moved) settle(e.type === "pointerup" && e.timeStamp - d.t < 80 ? d.v : 0);
    };
    const click = (e: MouseEvent) => {
      if (!swallowClick) return;
      e.preventDefault();
      e.stopPropagation();
      swallowClick = false;
    };
    let wheelStop = 0;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical: let the page scroll
      e.preventDefault();
      halt();
      offset += e.deltaX;
      render();
      window.clearTimeout(wheelStop);
      wheelStop = window.setTimeout(() => settle(), 140);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      const from = Math.round((target ?? offset) / s) * s;
      glideTo(from + (e.key === "ArrowRight" ? s : -s));
    };
    // Keyboard focus on a card near or past the edge turns it to the centre.
    const focus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (!t.matches(":focus-visible")) return;
      const i = slots.findIndex((slot) => slot.contains(t));
      if (i < 0) return;
      const x = ringX(i, count, target ?? offset, s);
      if (Math.abs(x) > el.clientWidth / 2 - w) glideTo((target ?? offset) + x);
    };
    const noGhost = (e: DragEvent) => e.preventDefault(); // links and images would start a native drag
    const resize = new ResizeObserver(() => {
      const prev = s;
      ({ s, w } = ringGeometry(el.clientWidth));
      // Same turn in slots, new pitch.
      offset *= s / prev;
      if (target !== null) target *= s / prev;
      render();
    });

    render();
    resize.observe(el);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("keydown", key);
    el.addEventListener("focusin", focus);
    el.addEventListener("dragstart", noGhost);
    return () => {
      halt();
      window.clearTimeout(wheelStop);
      resize.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("keydown", key);
      el.removeEventListener("focusin", focus);
      el.removeEventListener("dragstart", noGhost);
    };
  }, [count]);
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
  const rail = useRingRail(8);
  const spark = btcHistory ? sparkPath(btcHistory.slice(-60), 120, 46) : null;
  const yes = featured?.yesPrice ?? 0.5;
  const win = settled
    ? settled.outcome === "yes"
      ? settled.initialPriceBps / 10_000
      : 1 - settled.initialPriceBps / 10_000
    : null;
  const span = next ? Math.max(1, next.endTs - next.createdTs) : 1;

  // One of each, placed on the ring by useRingRail.
  const cards = [
      <Card
        key={0}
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
      </Card>,
      <Card
        key={1}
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
      </Card>,
      <Card
        key={2}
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
      </Card>,
      <Card
        key={3}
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
      </Card>,
      <Card
        key={4}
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
      </Card>,
      <Card
        key={5}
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
      </Card>,
      <Card
        key={6}
        i={6} className="bg-paper text-ink">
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
      </Card>,
      <Card
        key={7}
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
      </Card>,
  ];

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

      {/* Card ring: drag, swipe, trackpad or arrow keys turn it; see useRingRail. Before
          hydration the CSS variables place the cards where the hook will put them. */}
      <div
        ref={rail}
        aria-label="Highlights, drag sideways"
        className="relative mt-10 cursor-grab touch-pan-y overflow-hidden select-none data-[dragging]:cursor-grabbing"
        style={
          {
            height: RAIL_TOP + 256 + 48,
            "--rail-s": `max(${CARD_MIN_W + RAIL_GAP}px, calc((100vw + 60px) / 7))`,
            "--rail-w": `min(${CARD_MAX_W}px, calc(var(--rail-s) - ${RAIL_GAP}px))`,
          } as CSSProperties
        }
      >
        {cards.map((card, i) => {
          const u = i - (cards.length - 1) / 2;
          const { lift, h } = archAt(u);
          return (
            <div
              key={i}
              className="absolute left-1/2 will-change-transform"
              style={{
                top: RAIL_TOP,
                width: "var(--rail-w)",
                height: h,
                transform: `translate3d(calc(${u} * var(--rail-s) - var(--rail-w) / 2), ${lift}px, 0)`,
              }}
            >
              {card}
            </div>
          );
        })}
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
