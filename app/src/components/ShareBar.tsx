"use client";
import { useEffect, useState } from "react";
import { FEEDS, type CallView } from "@crier/core";

export const solflareBrowseUrl = (url: string, ref: string) =>
  `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}`;

export function ShareBar({ call, url }: { call: CallView; url: string }) {
  const [copied, setCopied] = useState(false);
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
  const text = `${call.headline}? Back it or fade it on Crier`;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <button
        type="button"
        data-testid="copy-link"
        onClick={async () => {
          if (navigator.share) {
            await navigator.share({ title: text, url }).catch(() => {});
            return;
          }
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
        className="rounded-full bg-ink px-4 py-2 font-semibold text-paper hover:bg-ink-soft"
      >
        {copied ? "Link copied" : "Share this call"}
      </button>
      <a
        href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full bg-white px-4 py-2 font-semibold hover:bg-paper-deep"
      >
        Post on X
      </a>
      <a
        href={solflareBrowseUrl(url, url)}
        data-testid="solflare-link"
        className="rounded-full bg-white px-4 py-2 font-semibold hover:bg-paper-deep"
      >
        Open in Solflare
      </a>
      {symbol && (
        <button
          type="button"
          data-testid="phoenix-follow"
          onClick={() => setPhoenixOpen((o) => !o)}
          aria-expanded={phoenixOpen}
          className="rounded-full bg-white px-4 py-2 font-semibold hover:bg-paper-deep"
        >
          Trade {call.asset} perps on Phoenix
        </button>
      )}
      {phoenixOpen && symbol && (
        <div role="alert" className="mt-2 w-full rounded-2xl border border-brass bg-brass/15 p-4 text-ink" data-testid="phoenix-warning">
          {phoenix && (
            <p className="mb-2 font-semibold" data-testid="phoenix-stats">
              {call.asset} perps on Phoenix: {phoenix.openInterest.toLocaleString("en-US", { maximumFractionDigits: 0 })}{" "}
              {call.asset} open interest, up to {phoenix.maxLeverage}x leverage.
            </p>
          )}
          Phoenix is a real perpetuals exchange on Solana mainnet. Trades there use real money and are not part of this
          devnet demo.
          <div className="mt-3 flex gap-2">
            <a
              href={`https://www.phoenix.trade/${symbol}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-ink px-4 py-1.5 font-semibold text-paper"
            >
              Open Phoenix
            </a>
            <button type="button" onClick={() => setPhoenixOpen(false)} className="rounded-full px-4 py-1.5 hover:bg-white/60">
              Stay here
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
