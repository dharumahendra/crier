"use client";
import { HedgeHint } from "./HedgeHint";
import { useEffect, useState } from "react";
import { FEEDS, type CallView } from "@crier/core";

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

/** Post on X, and the Phoenix perps hand-off (mainnet, so behind a warning). */
export function ShareBar({ call, url }: { call: CallView; url: string }) {
  const [phoenixOpen, setPhoenixOpen] = useState(false);
  const symbol = call.asset ? FEEDS[call.asset].phoenixSymbol : null;
  const [phoenix, setPhoenix] = useState<{ openInterest: number; maxLeverage: number } | null>(null);
  useEffect(() => {
    if (!phoenixOpen || !symbol || phoenix) return;
    fetch(`/api/phoenix?symbol=${symbol}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setPhoenix(j))
      .catch(() => {});
  }, [phoenixOpen, symbol, phoenix]);
  const pill = "press rounded-full border border-ink/25 px-4 py-2 text-[14px] font-medium hover:bg-ink hover:text-paper";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={`https://x.com/intent/post?text=${encodeURIComponent(shareText(call))}&url=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noreferrer"
        className={pill}
      >
        Post on X
      </a>
      {symbol && (
        <button type="button" data-testid="phoenix-follow" onClick={() => setPhoenixOpen((o) => !o)} aria-expanded={phoenixOpen} className={pill}>
          Trade {call.asset} perps on Phoenix
        </button>
      )}
      {phoenixOpen && symbol && (
        <div role="alert" className="drop-in mt-2 w-full rounded-2xl border border-fade bg-fade/20 p-4 text-ink" data-testid="phoenix-warning">          <HedgeHint call={call} />

          {phoenix && (
            <p className="mb-2 font-semibold" data-testid="phoenix-stats">
              {call.asset} perps on Phoenix: {phoenix.openInterest.toLocaleString("en-US", { maximumFractionDigits: 0 })} {call.asset}{" "}
              open interest, up to {phoenix.maxLeverage}x leverage.
            </p>
          )}
          Phoenix is a real perpetuals exchange on Solana mainnet. Trades there use real money and are not part of this devnet
          demo.
          <div className="mt-3 flex gap-2">
            <a href={`https://www.phoenix.trade/${symbol}`} target="_blank" rel="noreferrer" className="press rounded-full bg-ink px-4 py-1.5 font-semibold text-paper">
              Open Phoenix
            </a>
            <button type="button" onClick={() => setPhoenixOpen(false)} className="press rounded-full px-4 py-1.5 hover:bg-ink/10">
              Stay here
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
