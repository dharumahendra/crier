"use client";
import { HedgeHint } from "./HedgeHint";
import { useEffect, useState } from "react";
import { FEEDS, type CallView } from "@crier/core";
import { Icon } from "./ui";

export const solflareBrowseUrl = (url: string, ref: string) =>
  `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}`;

export const shareText = (call: CallView) => `${call.headline}? Back it or fade it on Crier`;

/** Native share sheet where there is one, otherwise copy the link. */
export function useShare(call: CallView, url: string) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: shareText(call), url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return { share, copied };
}

/** "Share card" and "Open in Solflare", under the trade panel. */
export function ShareActions({ call, url, className = "" }: { call: CallView; url: string; className?: string }) {
  const { share, copied } = useShare(call, url);
  const btn = "press flex items-center justify-center gap-2 rounded-2xl border border-current/30 px-3 py-3 text-[14px] font-medium hover:bg-ink/10";
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      <button type="button" data-testid="copy-link" onClick={share} className={btn}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="2.5" />
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="19" r="2.5" />
          <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
        </svg>
        {copied ? "Link copied" : "Share card"}
      </button>
      <a href={solflareBrowseUrl(url, url)} data-testid="solflare-link" className={btn}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
        </svg>
        Open in Solflare
      </a>
    </div>
  );
}

/**
 * Page 02 v2 "Share this call" card: copy, X, Telegram, OG card download, the
 * Phoenix perps hand-off (mainnet, so behind a warning), and the room split.
 */
export function ShareBar({ call, url, split }: { call: CallView; url: string; split?: RoomSplit | null }) {
  const [phoenixOpen, setPhoenixOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const symbol = call.asset ? FEEDS[call.asset].phoenixSymbol : null;
  const [phoenix, setPhoenix] = useState<{ openInterest: number; maxLeverage: number } | null>(null);
  useEffect(() => {
    if (!phoenixOpen || !symbol || phoenix) return;
    fetch(`/api/phoenix?symbol=${symbol}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setPhoenix(j))
      .catch(() => {});
  }, [phoenixOpen, symbol, phoenix]);
  const row = "flex min-h-12 w-full items-center gap-3 border-b border-white/15 py-3 text-left text-[16px] hover:text-accent";
  const text = shareText(call);

  return (
    <section aria-label="Share this call" className="rounded-[24px] bg-ink p-6 text-paper" data-testid="share-card">
      <p className="font-mono text-[11px] tracking-[0.16em] text-paper/60 uppercase">Share this call</p>
      <ul className="mt-2">
        <li>
          <button
            type="button"
            className={row}
            onClick={async () => {
              await navigator.clipboard.writeText(url).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Icon name="link" className="h-5 w-5" /> {copied ? "Link copied" : "Copy link"}
            <Icon name={copied ? "check" : "external"} className="ml-auto h-4 w-4 opacity-70" />
          </button>
        </li>
        <li>
          <a className={row} href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">
            <Icon name="send" className="h-5 w-5" /> Post on X <Icon name="external" className="ml-auto h-4 w-4 opacity-70" />
          </a>
        </li>
        <li>
          <a className={row} href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
            <Icon name="send" className="h-5 w-5" /> Send to Telegram <Icon name="external" className="ml-auto h-4 w-4 opacity-70" />
          </a>
        </li>
        <li>
          <a className={row} href={`/c/${call.address}/opengraph-image`} download={`crier-${call.address.slice(0, 6)}.png`}>
            <Icon name="download" className="h-5 w-5" /> Download card (OG) <Icon name="external" className="ml-auto h-4 w-4 opacity-70" />
          </a>
        </li>
        {symbol && (
          <li>
            <button type="button" data-testid="phoenix-follow" onClick={() => setPhoenixOpen((o) => !o)} aria-expanded={phoenixOpen} className={row}>
              <Icon name="coins" className="h-5 w-5" /> {call.asset} perps on Phoenix
              <Icon name="chevronDown" className="chev ml-auto h-4 w-4 opacity-70" />
            </button>
          </li>
        )}
      </ul>
      {phoenixOpen && symbol && (
        <div role="alert" className="drop-in mt-4 rounded-2xl bg-paper p-4 text-[14px] text-ink" data-testid="phoenix-warning">
          <HedgeHint call={call} />
          {phoenix && (
            <p className="mb-2 font-semibold" data-testid="phoenix-stats">
              {call.asset} perps on Phoenix: {phoenix.openInterest.toLocaleString("en-US", { maximumFractionDigits: 0 })} {call.asset} open interest, up to{" "}
              {phoenix.maxLeverage}x leverage.
            </p>
          )}
          <p className="flex gap-2 font-medium text-rust">
            <Icon name="external" className="h-5 w-5 shrink-0" />
            This opens Phoenix on Mainnet. Real money. Crier isn’t responsible.
          </p>
          <p className="mt-1 pl-7 text-ink-soft">Phoenix is a perpetuals exchange on Solana mainnet; trades there are not part of this devnet demo.</p>
          <div className="mt-3 flex gap-2">
            <a href={`https://www.phoenix.trade/${symbol}`} target="_blank" rel="noreferrer" className="press rounded-full border-2 border-rust px-4 py-2 font-semibold text-rust hover:bg-rust hover:text-paper">
              Continue ↗
            </a>
            <button type="button" onClick={() => setPhoenixOpen(false)} className="press rounded-full px-4 py-2 hover:bg-ink/10">
              Stay here
            </button>
          </div>
        </div>
      )}
      {split && split.back + split.fade > 0 && (
        <div className="mt-8" data-testid="room-split">
          <p className="font-mono text-[11px] tracking-[0.16em] text-paper/60 uppercase">Room split</p>
          <div className="mt-3 flex items-end justify-between">
            <p>
              <span className="display block text-[34px] font-normal">{Math.round(split.backPct * 100)}%</span>
              <span className="font-mono text-[11px] tracking-[0.14em] text-paper/60 uppercase">Back · {split.back}</span>
            </p>
            <p className="text-right">
              <span className="display block text-[34px] font-normal text-paper/70">{Math.round((1 - split.backPct) * 100)}%</span>
              <span className="font-mono text-[11px] tracking-[0.14em] text-paper/60 uppercase">Fade · {split.fade}</span>
            </p>
          </div>
          <div className="mt-3 flex h-1 gap-1">
            <span className="rounded-full bg-accent" style={{ width: `${split.backPct * 100}%` }} />
            <span className="flex-1 rounded-full bg-fade" />
          </div>
          <p className="mt-4 text-[14px] text-paper/70">Split by mUSDC traded, not by headcount. Counts are wallets in recent trades.</p>
        </div>
      )}
    </section>
  );
}

export interface RoomSplit {
  backPct: number;
  back: number;
  fade: number;
}

/** Room split from recent buys on one call: share of mUSDC per side, and wallets per side. */
export function roomSplit(items: { side: "back" | "fade"; verb: string; usdc: number; trader: string }[]): RoomSplit | null {
  const buys = items.filter((t) => t.verb === "backed" || t.verb === "faded");
  const vol = { back: 0, fade: 0 };
  const who = { back: new Set<string>(), fade: new Set<string>() };
  for (const t of buys) {
    vol[t.side] += t.usdc;
    who[t.side].add(t.trader);
  }
  const total = vol.back + vol.fade;
  if (total <= 0) return null;
  return { backPct: vol.back / total, back: who.back.size, fade: who.fade.size };
}
