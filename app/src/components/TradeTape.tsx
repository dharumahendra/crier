"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MIN_TAPE_TRADES, tapeAge, type TapeItem } from "@/lib/tape";
import type { TapeDto } from "@/lib/server/activity";
import { useActiveWallet } from "@/wallet/WalletContext";
import { useNow } from "./hooks";
import { SideChip, WalletTag } from "./Social";
import { Asterisk } from "./ui";

const amount = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 })} mUSDC`;

/** Recent trades, refreshed every 15 s; one market when `market` is given. */
export function useTape(market?: string) {
  const [data, setData] = useState<TapeDto | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/activity/recent${market ? `?market=${market}` : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setData(await r.json());
  }, [market]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);
  return data;
}

function Item({ item, now, me }: { item: TapeItem; now: number; me: string | null }) {
  return (
    <Link
      href={`/c/${item.call}`}
      className="flex shrink-0 items-center gap-3 px-6 text-[15px] whitespace-nowrap hover:text-accent-deep"
      data-testid="tape-item"
    >
      <WalletTag address={item.trader} team={item.team} you={item.trader === me} />
      <SideChip side={item.side} />
      <span className="text-muted">{item.verb}</span>
      <span className="font-semibold">{item.headline}</span>
      <span className="num">{amount(item.usdc)}</span>
      <span className="num text-muted" suppressHydrationWarning>
        {tapeAge(item.blockTime, now)}
      </span>
      <Asterisk className="ml-3 h-5 w-5 text-muted" />
    </Link>
  );
}

/** A2: the live tape under the hero. Hidden until there is enough activity to look alive. */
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
    <section aria-label="Recent trades" className="tape no-scrollbar overflow-x-auto bg-paper-deep py-3 text-ink" data-testid="trade-tape">
      <div className="marquee-track" style={{ animationDuration: `${Math.max(30, tape.items.length * 6)}s` }}>
        {[0, 1].map(run)}
      </div>
    </section>
  );
}

/** A2: newest trades on one call, under the trade panel. */
export function RecentTrades({ market }: { market: string }) {
  const tape = useTape(market);
  const now = useNow();
  const me = useActiveWallet().publicKey?.toBase58() ?? null;
  if (!tape || tape.items.length === 0) return null;
  return (
    <section aria-label="Recent trades on this call" className="rounded-[28px] bg-paper-deep p-5 sm:p-6" data-testid="recent-trades">
      <h2 className="kicker">Recent trades</h2>
      <ul className="mt-3 divide-y divide-rule">
        {tape.items.map((t) => (
          <li key={t.signature + t.verb} className="flex items-center gap-2 py-2.5 text-[14px]">
            <WalletTag address={t.trader} team={t.team} you={t.trader === me} />
            <SideChip side={t.side} className="ml-auto" />
            <span className="num w-24 text-right">{amount(t.usdc)}</span>
            <span className="num w-10 text-right text-muted" suppressHydrationWarning>
              {tapeAge(t.blockTime, now)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
