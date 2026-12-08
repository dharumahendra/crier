"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MIN_TAPE_TRADES, tapeAge, type TapeItem } from "@/lib/tape";
import type { TapeDto } from "@/lib/server/activity";
import { useActiveWallet } from "@/wallet/WalletContext";
import { useNow } from "./hooks";
import { SideChip, WalletTag } from "./Social";
import { SidePill, UpdatedAgo } from "./kit";
import { shortAddr } from "./format";

const amount = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 })} mUSDC`;

/** Recent trades, refreshed every 15 s; one market when `market` is given. */
export function useTape(market?: string) {
  const [data, setData] = useState<(TapeDto & { fetchedAt: number; failed: boolean }) | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/activity/recent${market ? `?market=${market}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData({ ...(await r.json()), fetchedAt: Math.floor(Date.now() / 1000), failed: false });
    else setData((d) => (d ? { ...d, failed: true } : d));
  }, [market]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);
  return data;
}

/** "SOL above $240.00" → "SOL > $240". */
const shortHeadline = (h: string) => h.replace(" above ", " > ").replace(" below ", " < ").replace(/\.00\b/, "");

function Item({ item, now, me }: { item: TapeItem; now: number; me: string | null }) {
  const back = item.side === "back";
  const sold = !/^(backed|faded)$/.test(item.verb);
  return (
    <Link href={`/c/${item.call}`} className="flex shrink-0 items-center gap-2 px-5 font-mono text-[13px] whitespace-nowrap hover:text-accent" data-testid="tape-item">
      <span className="text-paper/75">{item.team ? "Crier team" : shortAddr(item.trader)}</span>
      {item.trader === me && <span className="rounded-full bg-paper px-1.5 text-[11px] text-ink">you</span>}
      <span className={`font-bold ${back ? "text-accent" : "text-fade"}`}>
        {back ? "↑ BACK" : "↓ FADE"} {Math.round(item.usdc).toLocaleString("en-US")}
        {sold && " sold"}
      </span>
      <span className="text-paper/75">· {shortHeadline(item.headline)}</span>
      <span className="text-paper/40" suppressHydrationWarning>
        {tapeAge(item.blockTime, now)}
      </span>
    </Link>
  );
}

/** Page 01 v2 LIVE TAPE: an ink strip under the navbar. Hidden until there is enough activity to look alive. */
export function TradeTape() {
  const tape = useTape();
  const now = useNow();
  const me = useActiveWallet().publicKey?.toBase58() ?? null;
  if (!tape || tape.lastDay < MIN_TAPE_TRADES || tape.items.length === 0) return null;
  const run = (k: number) => (
    <div key={k} className="flex shrink-0 items-center" aria-hidden={k > 0 || undefined}>
      {tape.items.map((t) => (
        <Item key={t.signature + t.verb} item={t} now={now} me={me} />
      ))}
    </div>
  );
  return (
    <section aria-label="Live tape: recent trades" className="tape flex items-stretch bg-ink text-paper" data-testid="trade-tape">
      <p className="relative z-[1] flex shrink-0 items-center gap-2 border-r border-white/15 bg-ink px-4 py-3 font-mono text-[12px] font-bold tracking-[0.14em] uppercase sm:px-6">
        <span className="live-dot" aria-hidden />
        <span className="hidden sm:inline">Live tape</span>
      </p>
      <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto py-3">
        <div className="marquee-track" style={{ animationDuration: `${Math.max(30, tape.items.length * 6)}s` }}>
          {[0, 1].map(run)}
        </div>
      </div>
    </section>
  );
}
/** A2: newest trades on one call, under the trade panel (page 02 v2: flat list, your rows tinted). */
export function RecentTrades({ market }: { market: string }) {
  const tape = useTape(market);
  const now = useNow();
  const me = useActiveWallet().publicKey?.toBase58() ?? null;
  if (!tape || tape.items.length === 0) return null;
  return (
    <section aria-label="Recent trades on this call" className="border-t-2 border-ink pt-4" data-testid="recent-trades">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-mono text-[12px] font-bold tracking-[0.14em] uppercase">Recent trades</h2>
        <UpdatedAgo at={tape.fetchedAt} staleAfter={45} error={tape.failed} />
      </div>
      <ul className="mt-3 border-t border-rule">
        {tape.items.map((t) => (
          <li
            key={t.signature + t.verb}
            className={`flex items-center gap-2 border-b border-rule px-2 py-3 text-[14px] ${t.trader === me ? "bg-accent/20" : ""}`}
          >
            <span className="font-mono">{t.team ? "Crier team" : shortAddr(t.trader)}</span>
            {t.trader === me && <span className="rounded-full bg-ink px-1.5 font-mono text-[11px] text-paper">you</span>}
            <SidePill side={t.side} className="ml-auto" />
            {!/^(backed|faded)$/.test(t.verb) && <span className="text-[12px] text-muted">sold</span>}
            <span className="num font-mono">{amount(t.usdc)}</span>
            <span className="num w-9 text-right font-mono text-muted" suppressHydrationWarning>
              {tapeAge(t.blockTime, now)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}