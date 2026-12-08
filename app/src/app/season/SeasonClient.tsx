"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { MIN_SETTLED_FOR_SCORE } from "@crier/core";
import type { SeasonDto } from "@/lib/server/season";
import { callerDetail, MIN_TRADES, PODIUM_PRIZES, PRIZE_POOL, seasonLabel, seasonNumber, type CallerRow, type TraderRow } from "@/lib/season";
import { HOUSE_CALLER } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";
import { useSnapshot } from "@/components/hooks";
import { Accordion, Dots, ExpandRow, UpdatedAgo, YourCard } from "@/components/kit";
import { ArrowRight, ArrowUpRight, Icon, Star } from "@/components/ui";
import { SeasonClock } from "./SeasonClock";

type Tab = "callers" | "traders";
const SHOWN = 4; // table rows under the podium before "N more ranked"

const name = (a: string) => (a === HOUSE_CALLER ? "Crier house" : `${a.slice(0, 4)}…${a.slice(-4)}`);
const initial = (a: string) => (a === HOUSE_CALLER ? "C" : a[0].toUpperCase());
const score = (pts: number) => `${pts > 0 ? "+" : pts < 0 ? "−" : ""}${Math.abs(pts).toFixed(1)}`;
const pnl = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
const hit = (r: CallerRow) => `${Math.round((r.won / Math.max(1, r.settled)) * 100)}%`;
const day = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

interface Ranked {
  id: string;
  label: string;
  score: string;
}

export function SeasonClient({ s }: { s: SeasonDto }) {
  const [tab, setTab] = useState<Tab>("callers");
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? null;

  const ranked: Ranked[] =
    tab === "callers"
      ? s.callers.map((r) => ({ id: r.caller, label: name(r.caller), score: score(r.edgePts) }))
      : s.traders.map((r) => ({ id: r.wallet, label: name(r.wallet), score: pnl(r.pnl) }));

  return (
    <div className="pb-28 md:pb-0">
      <header className="wrap grid gap-8 pt-10 md:grid-cols-[1fr_auto] md:items-end md:pt-14">
        <div>
          <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 md:justify-start">
            <span className="font-mono text-[13px] font-bold tracking-[0.14em] text-accent uppercase">
              {seasonLabel(s.season)}
              <span className="hidden md:inline"> · Devnet</span>
            </span>
            <UpdatedAgo at={s.updatedAt} staleAfter={6 * 60} />
          </p>
          <h1 className="display mt-4 text-[54px] md:text-[96px]" aria-label="The leaderboard resets Sunday.">
            <span className="line-mask">
              <span className="line-up" style={{ ["--i" as string]: 0 }}>
                The leaderboard
              </span>
            </span>
            <span className="line-mask">
              <span className="line-up" style={{ ["--i" as string]: 1 }}>
                resets Sunday.
              </span>
            </span>
          </h1>
          <p className="mt-5 hidden max-w-xl text-[18px] leading-relaxed text-ink-soft md:block">
            Best callers and traders of the week split {PRIZE_POOL} test mUSDC. Score comes from settled calls only — no settled calls, no rank.
          </p>
        </div>
        <div className="hidden w-[310px] rounded-2xl bg-ink p-6 text-paper md:block">
          <p className="font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">Ends in</p>
          <SeasonClock end={s.season.end} />
          <p className="mt-5 flex items-center gap-2 border-t border-white/15 pt-4 font-mono text-[12px] tracking-[0.08em] uppercase">
            <Icon name="coins" className="h-4 w-4 text-accent" /> Pool {PRIZE_POOL} mUSDC <span className="normal-case">(test)</span>
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink px-5 py-4 text-paper md:hidden">
          <span className="font-mono text-[11px] tracking-[0.12em] whitespace-nowrap text-paper/55 uppercase">Ends in</span>
          <SeasonClock end={s.season.end} inline />
          <span className="font-mono text-[11px] tracking-[0.12em] whitespace-nowrap text-accent uppercase">{PRIZE_POOL} pool</span>
        </div>
      </header>

      <div className="wrap mt-8 hidden md:block">
        <You s={s} tab={tab} me={me} />
      </div>

      <div className="mt-10 border-b border-rule md:mt-12">
        <div className="wrap flex items-end justify-between gap-6">
          <div role="tablist" aria-label="Board" className="flex gap-8">
            {(["callers", "traders"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`display -mb-px border-b-[3px] pb-3 text-[30px] tracking-[-0.05em] capitalize transition-colors md:text-[28px] ${
                  tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink-soft"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <p className="hidden pb-2 font-mono text-[12px] text-muted md:block">
            Caller needs ≥{MIN_SETTLED_FOR_SCORE} settled · Trader needs ≥{MIN_TRADES} trades
          </p>
        </div>
      </div>

      <section className="wrap" aria-label={tab === "callers" ? "Callers" : "Traders"}>
        {tab === "traders" && s.partial && (
          <p className="mt-4 font-mono text-[12px] text-muted">Still reading this week&apos;s trades from devnet; standings may move.</p>
        )}
        <Podium top={ranked.slice(0, 3)} tab={tab} />
        {tab === "callers" ? <CallerBoard s={s} me={me} /> : <TraderBoard rows={s.traders} me={me} />}
      </section>

      <section className="wrap mt-16 grid gap-8 md:mt-20 md:grid-cols-[minmax(0,330px)_1fr] md:gap-16" aria-label="Rules">
        <div className="hidden md:block">
          <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">How it works</p>
          <h2 className="display mt-3 text-[44px]">
            Scoring, rules,
            <br />
            history.
          </h2>
        </div>
        <div className="md:border-t-2 md:border-ink">
          <Accordion title="How scoring works" openOnDesktop>
            <ul className="space-y-2.5 text-[16px] text-ink-soft">
              {[
                `Caller score = edge in points: how much more often the caller's calls hit than the market expected when each opened. Only calls Pyth settled this week count (≥${MIN_SETTLED_FOR_SCORE} to rank).`,
                `Trader score = realised P&L in mUSDC on calls settled this week: sells and claims minus buys. Wins count once claimed (≥${MIN_TRADES} trades).`,
                "Ties break by more settled calls, then more hits. Standings refresh every few minutes; the board is computed by Crier from on-chain data.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="text-accent" aria-hidden>
                    →
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Accordion>
          <Accordion title="Rules">
            <ul className="space-y-2.5 text-[16px] text-ink-soft">
              {[
                "A season is one UTC week, Monday 00:00 to Sunday 23:59.",
                "Every call settled from Pyth counts; the few early admin-settled calls do not, the same as the on-chain record.",
                `Prizes: ${PODIUM_PRIZES.join(" / ")} test mUSDC for the top three callers and the top three traders. Wallets run by the Crier team are excluded.`,
                "Prizes are test mUSDC on Solana devnet with no real value, sent by hand after the week ends and a check for wash trading between linked wallets.",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="text-accent" aria-hidden>
                    →
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Accordion>
          <Accordion title="Past seasons">
            {s.previous ? (
              <p className="text-[16px] text-ink-soft" data-testid="season-previous">
                {seasonLabel(s.previous.season)} ({day(s.previous.season.start)} – {day(s.previous.season.end - 1)}) ·{" "}
                {s.previous.callers[0] ? (
                  <>
                    champion{" "}
                    <Link href={`/u/${s.previous.callers[0].caller}`} className="font-semibold text-ink hover:text-accent-deep">
                      {name(s.previous.callers[0].caller)}
                    </Link>{" "}
                    · {score(s.previous.callers[0].edgePts)}
                  </>
                ) : (
                  "no caller qualified"
                )}
                {s.previous.traders[0] && (
                  <>
                    {" "}
                    · top trader {name(s.previous.traders[0].wallet)} · {pnl(s.previous.traders[0].pnl)} mUSDC
                  </>
                )}
              </p>
            ) : (
              <p className="text-[16px] text-ink-soft">{seasonNumber(s.season) === 1 ? "This is the first season." : "No earlier season had a qualifying caller or trader."}</p>
            )}
          </Accordion>
        </div>
      </section>

      <div className="fixed inset-x-3 bottom-3 z-30 md:hidden">
        <You s={s} tab={tab} me={me} bar />
      </div>
    </div>
  );
}

/* ---------------- Your season ---------------- */

function You({ s, tab, me, bar = false }: { s: SeasonDto; tab: Tab; me: string | null; bar?: boolean }) {
  const { data } = useSnapshot(60_000);
  const mine = useMemo(() => (me && data ? callerDetail(me, data.calls, s.season) : null), [me, data, s.season]);
  if (!me)
    return bar ? (
      <BarShell label="Your season" value="Connect to see your rank" action={<ConnectButton />} />
    ) : (
      <YourCard variant="disconnected" onConnect={() => window.dispatchEvent(new Event("crier:open-wallet"))} />
    );

  const isCaller = tab === "callers";
  const rows = isCaller ? s.callers.map((r) => r.caller) : s.traders.map((r) => r.wallet);
  const idx = rows.indexOf(me);
  const cta = isCaller ? (
    <CtaLink href="/new" label={bar ? "Make a call" : "Make a call to climb"} />
  ) : (
    <CtaLink href="/#live" label={bar ? "Trade a call" : "Trade a call to climb"} />
  );

  if (idx < 0) {
    if (bar)
      return (
        <BarShell
          label="Your season"
          value={isCaller ? `${mine?.settledThisSeason ?? 0} of ${MIN_SETTLED_FOR_SCORE} settled` : `${MIN_TRADES} trades to rank`}
          action={cta}
        />
      );
    return isCaller ? (
      <YourCard
        variant="progress"
        have={mine?.settledThisSeason ?? null}
        need={MIN_SETTLED_FOR_SCORE}
        what="settled calls to rank"
        hint={
          (mine?.settledThisSeason ?? 0) >= MIN_SETTLED_FOR_SCORE - 1
            ? "One more settled call puts you on the board."
            : "Calls that settle this week count. Make one that ends before Sunday."
        }
      />
    ) : (
      <YourCard variant="progress" have={null} need={MIN_TRADES} what="trades on calls that settle this week to rank" hint="Back or Fade calls ending before Sunday; wins count once claimed." />
    );
  }

  const rank = idx + 1;
  const change = isCaller ? (s.details[me]?.change ?? null) : null;
  const value = isCaller ? score(s.callers[idx].edgePts) : pnl(s.traders[idx].pnl);
  if (bar)
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-ink py-3 pr-3 pl-5 text-paper shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">Your season</p>
          <p className="flex items-baseline gap-2">
            <span className="display text-[30px]">#{rank}</span>
            <span className="num text-[13px] text-accent">
              {value}
              {change ? ` · ${change > 0 ? "↑" : "↓"}${Math.abs(change)}` : ""}
            </span>
          </p>
        </div>
        {cta}
      </div>
    );
  const stat = (k: string, v: React.ReactNode, cls = "") => (
    <div>
      <p className="font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">{k}</p>
      <p className={`display mt-1 text-[30px] tracking-[-0.04em] ${cls}`}>{v}</p>
    </div>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-4 rounded-2xl bg-ink px-6 py-4 text-paper" data-testid="your-season">
      <div className="flex items-center gap-4">
        <span className="h-11 w-11 rounded-full bg-accent" aria-hidden />
        <div>
          <p className="font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">Your season</p>
          <p className="text-[16px] font-semibold">
            {name(me)} · {isCaller ? "Caller" : "Trader"}
          </p>
        </div>
      </div>
      <div className="flex gap-8">
        {stat("Rank", `#${rank}`, "text-accent")}
        {stat("Of", rows.length, "text-paper/60")}
        {stat(isCaller ? "Score" : "P&L", value)}
        {change !== null && stat("Today", change === 0 ? "–" : `${change > 0 ? "↑" : "↓"}${Math.abs(change)}`, change > 0 ? "text-ok" : change < 0 ? "text-rust" : "")}
      </div>
      <div className="ml-auto">{cta}</div>
    </div>
  );
}

function CtaLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="press inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-accent px-5 text-[16px] font-semibold text-ink hover:bg-accent-deep">
      {label} <ArrowUpRight className="h-4 w-4" />
    </Link>
  );
}

function ConnectButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("crier:open-wallet"))}
      className="press h-12 shrink-0 rounded-full bg-accent px-5 text-[16px] font-semibold text-ink hover:bg-accent-deep"
    >
      Connect
    </button>
  );
}

function BarShell({ label, value, action }: { label: string; value: string; action: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-ink py-3 pr-3 pl-5 text-paper shadow-[0_18px_40px_-18px_rgb(0_0_0/0.6)]">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] tracking-[0.14em] text-paper/55 uppercase">{label}</p>
        <p className="truncate text-[16px] font-semibold">{value}</p>
      </div>
      {action}
    </div>
  );
}

/* ---------------- Podium ---------------- */

function Podium({ top, tab }: { top: Ranked[]; tab: Tab }) {
  // second, first, third; blocks grow in that order.
  const slots = [
    { i: 1, h: "h-[150px] md:h-[186px]", block: "bg-ink text-paper", prize: "text-accent", avatar: "h-12 w-12 bg-ink text-paper" },
    { i: 0, h: "h-[200px] md:h-[254px]", block: "bg-accent text-ink", prize: "text-ink", avatar: "h-14 w-14 bg-ink text-paper" },
    { i: 2, h: "h-[118px] md:h-[145px]", block: "border-2 border-b-0 border-ink bg-paper-deep text-muted", prize: "text-ink", avatar: "h-12 w-12 bg-ink text-paper" },
  ];
  return (
    <ol className="mx-auto mt-10 grid max-w-[800px] grid-cols-3 items-end gap-3 border-b-[3px] border-ink md:mt-14 md:gap-4" aria-label="Top three">
      {slots.map((slot, order) => {
        const r = top[slot.i];
        return (
          <li key={slot.i} className="flex flex-col items-center text-center" style={{ order }}>
            {r ? (
              <>
                {slot.i === 0 ? (
                  <span className="relative grid h-[88px] w-[88px] place-items-center md:h-[104px] md:w-[104px]">
                    <Star spikes={12} className="spin-24 absolute inset-0 -z-0 h-full w-full text-accent" />
                    <span className={`relative grid place-items-center rounded-full text-[20px] font-bold ${slot.avatar}`}>{initial(r.id)}</span>
                  </span>
                ) : (
                  <span className={`grid place-items-center rounded-full text-[18px] font-bold ${slot.avatar}`}>{initial(r.id)}</span>
                )}
                <Link href={tab === "callers" ? `/u/${r.id}` : `/u/${r.id}`} className="mt-2 max-w-full truncate text-[15px] font-semibold hover:text-accent-deep md:text-[17px]">
                  {r.label}
                </Link>
                <span className="hidden font-mono text-[11px] tracking-[0.12em] text-muted uppercase md:block">
                  {tab === "callers" ? "Score" : "P&L"} {r.score}
                </span>
              </>
            ) : (
              <>
                <span className="grid h-12 w-12 place-items-center rounded-full border-2 border-ink" aria-hidden>
                  <Icon name="plus" className="hidden h-5 w-5 md:block" />
                </span>
                <span className="mt-2 text-[16px] font-semibold text-accent md:text-ink">Open spot</span>
                <Link href={tab === "callers" ? "/new" : "/#live"} className="hidden font-mono text-[12px] text-accent hover:underline md:block">
                  Claim it →
                </Link>
              </>
            )}
            <div className={`grow-up mt-3 flex w-full flex-col justify-between rounded-t-2xl p-4 text-left md:p-5 ${slot.h} ${slot.block}`} style={{ ["--i" as string]: order }}>
              <span className="display text-[44px] md:text-[68px]">#{slot.i + 1}</span>
              <span className={`num text-[12px] font-bold md:text-[13px] ${slot.prize}`}>
                {PODIUM_PRIZES[slot.i]} mUSDC<span className="hidden md:inline"> (test)</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------- Boards ---------------- */

const head = "font-mono text-[11px] tracking-[0.14em] text-muted uppercase";
const CALLER_COLS = "grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-4 md:grid-cols-[48px_minmax(0,1fr)_90px_90px_140px_90px_90px]";

function CallerBoard({ s, me }: { s: SeasonDto; me: string | null }) {
  const [open, setOpen] = useState<string | null>(s.callers[3]?.caller ?? null);
  const [all, setAll] = useState(false);
  const rest = s.callers.slice(3);
  if (s.callers.length === 0) return <p className="mt-8 text-[16px] text-ink-soft">No callers qualify yet this week.</p>;
  const myIdx = me ? s.callers.findIndex((r) => r.caller === me) : -1;
  const shown = all ? rest : rest.slice(0, SHOWN);
  const hidden = rest.length - shown.length;
  const meHidden = myIdx >= 3 + SHOWN && !all;

  const row = (r: CallerRow, rank: number) => {
    const d = s.details[r.caller];
    const you = r.caller === me;
    return (
      <ExpandRow
        key={r.caller}
        you={you}
        open={open === r.caller}
        onToggle={() => setOpen((o) => (o === r.caller ? null : r.caller))}
        head={
          <span className={CALLER_COLS}>
            <span className={`display text-[24px] ${you ? "text-accent" : ""}`}>{rank}</span>
            <span className="flex min-w-0 flex-col gap-1.5 md:flex-row md:items-center md:gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <span className={`hidden h-8 w-8 shrink-0 rounded-full md:block ${you ? "bg-accent" : "bg-ink"}`} aria-hidden />
                <span className="truncate text-[18px] font-semibold md:text-[17px]">{you ? `You · ${name(r.caller)}` : name(r.caller)}</span>
              </span>
              <span className="md:hidden">
                <Dots results={d?.last.map((x) => x.result) ?? []} pad={8} size={10} />
              </span>
            </span>
            <span className="num hidden text-[15px] md:block">{r.settled}</span>
            <span className="num hidden text-[15px] md:block">{hit(r)}</span>
            <span className="hidden md:block">
              <Dots results={d?.last.map((x) => x.result) ?? []} pad={8} size={9} />
            </span>
            <span className="display text-right text-[24px] md:text-left md:text-[22px]">{score(r.edgePts)}</span>
            <span className="num hidden text-[14px] md:block">–</span>
          </span>
        }
        panel={
          <div className="grid gap-6 px-3 pb-6 md:grid-cols-[48px_1fr_1fr_1.2fr_auto] md:items-end md:px-4">
            <span className="hidden md:block" />
            <Fact k="Edge" v={score(r.edgePts) + " pts"} sub="hits over the opening odds" />
            <Fact k="Contrarian" v={String(r.contrarian)} sub="hits the market priced under 50%" />
            {d?.best ? (
              <Fact
                k="Best call"
                v={
                  <Link href={`/c/${d.best.call}`} className="hover:text-accent-deep">
                    {d.best.headline}
                  </Link>
                }
                sub={`settled ✓ · ${d.best.multiple}× payout`}
              />
            ) : (
              <Fact k="Best call" v="–" sub="no win settled yet" />
            )}
            <Link href={`/u/${r.caller}`} className="inline-flex items-center gap-2 self-center text-[16px] font-semibold hover:text-accent-deep">
              Open profile <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        }
      />
    );
  };

  return (
    <div data-testid="season-callers">
      <div className={`${CALLER_COLS} hidden border-b border-ink px-4 py-3 md:grid`}>
        <span className={head}>#</span>
        <span className={head}>Caller</span>
        <span className={head}>Settled</span>
        <span className={head}>Hit rate</span>
        <span className={head}>Last 8</span>
        <span className={head}>Score</span>
        <span className={head}>Prize</span>
      </div>
      <ul>
        {shown.map((r, i) => row(r, i + 4))}
        {hidden > 0 && (
          <li className="border-b border-rule">
            <button type="button" onClick={() => setAll(true)} className="w-full px-4 py-2.5 text-left font-mono text-[12px] text-muted hover:text-ink">
              ··· &nbsp;{hidden} more ranked
            </button>
          </li>
        )}
        {meHidden && row(s.callers[myIdx], myIdx + 1)}
      </ul>
    </div>
  );
}

const TRADER_COLS = "grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-4 md:grid-cols-[48px_minmax(0,1fr)_90px_90px_140px_90px]";

function TraderBoard({ rows, me }: { rows: TraderRow[]; me: string | null }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="mt-8 text-[16px] text-ink-soft">No traders qualify yet this week.</p>;
  const rest = rows.slice(3);
  const shown = all ? rest : rest.slice(0, SHOWN);
  const hidden = rest.length - shown.length;
  const myIdx = me ? rows.findIndex((r) => r.wallet === me) : -1;
  const line = (r: TraderRow, rank: number) => {
    const you = r.wallet === me;
    return (
      <li key={r.wallet} className={`border-b border-rule px-3 py-4 md:px-4 ${you ? "bg-accent/18" : ""}`}>
        <span className={TRADER_COLS}>
          <span className={`display text-[24px] ${you ? "text-accent" : ""}`}>{rank}</span>
          <span className="flex min-w-0 items-center gap-3">
            <span className={`hidden h-8 w-8 shrink-0 rounded-full md:block ${you ? "bg-accent" : "bg-ink"}`} aria-hidden />
            <span className="truncate text-[17px] font-semibold">{you ? `You · ${name(r.wallet)}` : name(r.wallet)}</span>
          </span>
          <span className="num hidden text-[15px] md:block">{r.trades}</span>
          <span className="num hidden text-[15px] md:block">{r.calls}</span>
          <span className={`display text-right text-[22px] md:text-left ${r.pnl > 0 ? "text-ok" : r.pnl < 0 ? "text-rust" : ""}`}>{pnl(r.pnl)}</span>
          <span className="num hidden text-[14px] md:block">–</span>
        </span>
      </li>
    );
  };
  return (
    <div data-testid="season-traders">
      <div className={`${TRADER_COLS} hidden border-b border-ink px-4 py-3 md:grid`}>
        <span className={head}>#</span>
        <span className={head}>Trader</span>
        <span className={head}>Trades</span>
        <span className={head}>Calls</span>
        <span className={head}>P&amp;L (mUSDC)</span>
        <span className={head}>Prize</span>
      </div>
      <ul>
        {shown.map((r, i) => line(r, i + 4))}
        {hidden > 0 && (
          <li className="border-b border-rule">
            <button type="button" onClick={() => setAll(true)} className="w-full px-4 py-2.5 text-left font-mono text-[12px] text-muted hover:text-ink">
              ··· &nbsp;{hidden} more ranked
            </button>
          </li>
        )}
        {myIdx >= 3 + SHOWN && !all && line(rows[myIdx], myIdx + 1)}
      </ul>
    </div>
  );
}

function Fact({ k, v, sub }: { k: string; v: React.ReactNode; sub: string }) {
  return (
    <div>
      <p className={head}>{k}</p>
      <p className="display mt-1.5 text-[26px] tracking-[-0.04em]">{v}</p>
      <p className="mt-1 text-[13px] text-ink-soft">{sub}</p>
    </div>
  );
}
