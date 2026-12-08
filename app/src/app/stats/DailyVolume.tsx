"use client";
import { useMemo, useState } from "react";
import { useActiveWallet } from "@/wallet/WalletContext";
import { Icon } from "@/components/ui";

export interface DayRow {
  t: number;
  usdc: number;
  trader: string;
  follower?: string;
  call: string;
  asset: "SOL" | "BTC" | null;
}

type Asset = "all" | "SOL" | "BTC";
type Range = 7 | 30 | 0;
type Metric = "volume" | "trades" | "traders";
const DAY = 86_400;
const METRIC: Record<Metric, string> = { volume: "Volume", trades: "Trades", traders: "Traders" };
const n = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const pill = (on: boolean) =>
  `press min-h-11 shrink-0 rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap ${on ? "border-paper bg-paper text-ink" : "border-white/20 hover:border-paper"}`;

/** Page 05 v2: daily bars by asset and range, with the connected wallet's part stacked on top. */
export function DailyVolume({ rows, now }: { rows: DayRow[]; now: number }) {
  const me = useActiveWallet().publicKey?.toBase58() ?? null;
  const [asset, setAsset] = useState<Asset>("all");
  const [range, setRange] = useState<Range>(30);
  const [metric, setMetric] = useState<Metric>("volume");
  const [hover, setHover] = useState<number | null>(null);

  const view = useMemo(() => {
    const today = Math.floor(now / DAY);
    const scoped = rows.filter((r) => asset === "all" || r.asset === asset);
    const firstDay = scoped.length ? Math.floor(Math.min(...scoped.map((r) => r.t)) / DAY) : today;
    const from = range === 0 ? firstDay : today - range + 1;
    const inRange = scoped.filter((r) => Math.floor(r.t / DAY) >= from);
    const mine = (r: DayRow) => !!me && (r.trader === me || r.follower === me);
    const days = Array.from({ length: today - from + 1 }, (_, i) => {
      const day = from + i;
      const rs = inRange.filter((r) => Math.floor(r.t / DAY) === day);
      const you = rs.filter(mine);
      const val = (list: DayRow[]) =>
        metric === "volume" ? list.reduce((s, r) => s + r.usdc, 0) : metric === "trades" ? list.length : new Set(list.map((r) => r.follower ?? r.trader)).size;
      return { day, all: val(rs), you: val(you) };
    });
    const volume = inRange.reduce((s, r) => s + r.usdc, 0);
    const yours = inRange.filter(mine).reduce((s, r) => s + r.usdc, 0);
    return {
      days,
      volume,
      calls: new Set(inRange.map((r) => r.call)).size,
      traders: new Set(inRange.map((r) => r.follower ?? r.trader)).size,
      share: volume > 0 && me ? (yours / volume) * 100 : null,
    };
  }, [rows, asset, range, metric, now, me]);

  const max = Math.max(1, ...view.days.map((d) => d.all));
  const label = range === 0 ? "all time" : `${range}d`;
  const fmt = (v: number) => (metric === "volume" ? `${n(v)} mUSDC` : n(v));

  return (
    <section className="mt-16" aria-labelledby="daily" data-testid="daily-volume">
      <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">Devnet traction · off-chain indexer</p>
      <div className="mt-3 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <h2 id="daily" className="display text-[48px] md:text-[80px]">
          Daily {METRIC[metric].toLowerCase()}
        </h2>
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0 lg:mb-3">
          {(["all", "SOL", "BTC"] as const).map((a) => (
            <button key={a} type="button" aria-pressed={asset === a} onClick={() => setAsset(a)} className={pill(asset === a)}>
              {a === "all" ? "All assets" : a}
            </button>
          ))}
          <Select label="Range" value={String(range)} onChange={(v) => setRange(Number(v) as Range)} options={[["7", "Last 7 days"], ["30", "Last 30 days"], ["0", "All time"]]} />
          <Select label="Metric" value={metric} onChange={(v) => setMetric(v as Metric)} options={Object.entries(METRIC)} />
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 border-t-2 border-paper md:grid-cols-4">
        {[
          [`Volume ${label}`, `${n(view.volume)} mUSDC`],
          ["Calls traded", n(view.calls)],
          ["Traders", n(view.traders)],
        ].map(([k, v]) => (
          <div key={k} className="border-b border-white/15 py-5 pr-4 md:border-r md:px-5 md:first:pl-0">
            <p className="font-mono text-[11px] tracking-[0.12em] text-paper/55 uppercase">{k}</p>
            <p className="display mt-2 text-[28px] md:text-[34px]">{v}</p>
          </div>
        ))}
        <div className="border-b border-white/15 bg-accent/15 px-5 py-5">
          <p className="font-mono text-[11px] tracking-[0.12em] text-accent uppercase">Your share</p>
          <p className="display mt-2 text-[28px] md:text-[34px]" data-testid="your-share">
            {view.share === null ? "—" : `${view.share.toFixed(view.share < 10 ? 1 : 0)}%`}
          </p>
        </div>
      </div>

      <div className="relative mt-10 flex h-[300px] items-end gap-1 border-b border-paper/60 md:gap-2" onMouseLeave={() => setHover(null)}>
        {view.days.map((d, i) => {
          const on = hover === i;
          return (
            <button
              key={d.day}
              type="button"
              aria-label={`${new Date(d.day * DAY * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}: ${fmt(d.all)}${me ? `, you ${fmt(d.you)}` : ""}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              className="relative flex h-full min-w-0 flex-1 flex-col justify-end"
            >
              <span className="grow-up flex w-full flex-col justify-end" style={{ height: `${(d.all / max) * 100}%`, ["--i" as string]: i % 12 }}>
                {d.you > 0 && <span className="w-full bg-accent" style={{ height: `${(d.you / Math.max(d.all, 1)) * 100}%`, minHeight: 4 }} />}
                <span className={`w-full flex-1 ${on ? "bg-paper" : "bg-[#3a3734]"}`} style={{ minHeight: d.all > 0 ? 3 : 0 }} />
              </span>
              {on && (
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 rounded-xl bg-paper px-3 py-2 text-left whitespace-nowrap text-ink shadow-lg">
                  <span className="block font-mono text-[10px] tracking-[0.12em] text-muted uppercase">
                    {new Date(d.day * DAY * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                  </span>
                  <span className="block text-[15px] font-bold">{fmt(d.all)}</span>
                  {me && d.all > 0 && (
                    <span className="block font-mono text-[11px] text-accent-deep">
                      You {fmt(d.you)} · {((d.you / d.all) * 100).toFixed(1)}%
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[11px] text-paper/55">
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 bg-[#3a3734]" /> Everyone
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 bg-accent" /> You{me ? "" : " (shows once a wallet is connected)"}
        </span>
        <span>UTC days</span>
      </p>
    </section>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="relative shrink-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 appearance-none rounded-full border border-white/20 bg-ink py-2 pr-10 pl-4 text-[15px] font-semibold text-paper hover:border-paper"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2" />
    </label>
  );
}
