"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PublicKey, type AccountInfo } from "@solana/web3.js";
import { deriveLpPosition } from "@pm-amm/sdk";
import {
  PM_AMM_PROGRAM_ID,
  buildLpExitIxs,
  buildWithdrawFeesIxs,
  callerAuthorityUsdc,
  MIN_SETTLED_FOR_SCORE,
  callerScore,
  decodeMarket,
  lpHasPending,
  sortFeed,
  tokenAmount,
  toUsdc,
  type CallView,
  type CallerRecord,
} from "@crier/core";
import { getClients } from "@/lib/clients";
import { friendlyError } from "@/lib/txError";
import { explorerAddress, explorerTx, G2_ENABLED, HOUSE_CALLER } from "@/lib/env";
import { CopyPanel } from "@/components/CopyPanel";
import { useActiveWallet } from "@/wallet/WalletContext";
import { CallRow } from "@/components/CallRow";
import { useNow, useSnapshot } from "@/components/hooks";
import { shortAddr } from "@/components/format";
import { ArrowRight, Icon, Kicker } from "@/components/ui";
import { CONTRARIAN_HELP, EDGE_HELP, fmtEdge, fmtHit } from "@/components/Score";
import { Dots } from "@/components/kit";
import { simulateCopy } from "@/lib/copysim";
import { useSeasonRank } from "@/components/useSeasonRank";
import { RecordShare } from "@/components/RecordShare";
import { FollowButton, useFollowerCount } from "@/components/Follow";

type Tab = "open" | "settled" | "stale";
const n2 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Square({ call }: { call: CallView }) {
  const base = "h-7 w-7 rounded-md sm:h-9 sm:w-9";
  const title = `${call.headline}: ${call.phase === "resolved" ? (call.outcome === "yes" ? "hit" : "missed") : call.phase}`;
  if (call.phase === "resolved" && !call.adminResolved)
    return <Link href={`/c/${call.address}`} title={title} className={`${base} ${call.outcome === "yes" ? "bg-ink" : "bg-fade"}`} />;
  if (call.phase === "resolved" || call.phase === "stale" || call.phase === "voidable")
    return <Link href={`/c/${call.address}`} title={title} className={`${base} bg-ink/20`} />;
  return <Link href={`/c/${call.address}`} title={title} className={`${base} border-2 border-dashed border-ink/40`} />;
}

export function ProfileClient({
  caller,
  initialCalls,
  initialRecord,
  treasury,
  feeSplitBps,
}: {
  caller: string;
  initialCalls: CallView[];
  initialRecord: CallerRecord | null;
  treasury: string | null;
  feeSplitBps: number;
}) {
  const wallet = useActiveWallet();
  const now = useNow();
  const { data, reload } = useSnapshot(30_000);
  const calls = sortFeed(data ? data.calls.filter((c) => c.caller === caller) : initialCalls);
  const rec = data?.callers[caller] ?? initialRecord;
  const score = callerScore(caller, calls);
  const isMe = wallet.publicKey?.toBase58() === caller;
  const [followers, setFollowers] = useFollowerCount(caller);
  const [fees, setFees] = useState<bigint | null>(null);
  const [lpMarkets, setLpMarkets] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const [tab, setTab] = useState<Tab>("open");
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const seasonRank = useSeasonRank(caller);

  const loadFees = useCallback(async () => {
    const info = await wallet.connection.getAccountInfo(callerAuthorityUsdc(new PublicKey(caller))).catch(() => null);
    setFees(tokenAmount(info?.data) ?? 0n);
  }, [wallet.connection, caller]);

  // Settled calls where the caller still has a liquidity position to collect.
  const resolvedKey = calls.filter((c) => c.phase === "resolved").map((c) => c.market).join(",");
  const loadLp = useCallback(async () => {
    if (!isMe || !resolvedKey) return setLpMarkets([]);
    const markets = resolvedKey.split(",");
    const owner = new PublicKey(caller);
    const lpKeys = markets.map((m) => deriveLpPosition(PM_AMM_PROGRAM_ID, new PublicKey(m), owner));
    const infos = await wallet.connection
      .getMultipleAccountsInfo([...markets.map((m) => new PublicKey(m)), ...lpKeys])
      .catch(() => [] as (AccountInfo<Buffer> | null)[]);
    // The position account stays open after collecting, so check what is still owed.
    setLpMarkets(
      markets.filter((_, i) => {
        const market = infos[i];
        const lp = infos[markets.length + i];
        return !!market && !!lp && lpHasPending(lp.data, market.data);
      }),
    );
  }, [isMe, resolvedKey, caller, wallet.connection]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);
  useEffect(() => {
    void loadLp();
  }, [loadLp]);

  const run = async (label: string, fn: () => Promise<{ text: string; sig: string }>) => {
    setBusy(label);
    setNotice(null);
    try {
      const r = await fn();
      setNotice({ ok: true, ...r });
      await Promise.all([loadFees(), loadLp(), wallet.refresh(), reload()]);
    } catch (e) {
      setNotice({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(null);
    }
  };

  const withdraw = () =>
    run("withdraw", async () => {
      const ixs = await buildWithdrawFeesIxs(getClients(), { caller: wallet.publicKey!, treasury: new PublicKey(treasury!) });
      const sig = await wallet.send(ixs);
      const mine = (toUsdc(fees ?? 0n) * (10_000 - feeSplitBps)) / 10_000;
      return { text: `Withdrew ${n2(mine)} mUSDC to your wallet.`, sig };
    });

  const collect = (market: string) =>
    run(`lp:${market}`, async () => {
      const info = await wallet.connection.getAccountInfo(new PublicKey(market));
      const ixs = await buildLpExitIxs(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(market),
        marketState: decodeMarket(info!.data),
      });
      const sig = await wallet.send(ixs);
      return { text: "Collected your liquidity from the settled market.", sig };
    });

  const settled = (rec?.callsWon ?? 0) + (rec?.callsLost ?? 0);
  const feeUsdc = toUsdc(fees ?? 0n);
  const toYou = (feeUsdc * (10_000 - feeSplitBps)) / 10_000;
  const withdrawn = rec ? toUsdc(BigInt(rec.feesWithdrawn)) : 0;
  const name = caller === HOUSE_CALLER ? "Crier house" : shortAddr(caller);
  const since = calls.length ? Math.min(...calls.map((c) => c.createdTs)) : null;
  const lists: Record<Tab, CallView[]> = {
    open: calls.filter((c) => c.phase === "live" || c.phase === "resolvable"),
    settled: calls.filter((c) => c.phase === "resolved"),
    stale: calls.filter((c) => c.phase === "stale" || c.phase === "voidable"),
  };
  const last20 = [...calls].sort((a, b) => a.createdTs - b.createdTs).slice(-20);

  return (
    <>
      <section className="bg-ink text-paper" aria-label="Caller">
        <div className="wrap border-b border-white/10 pt-8 pb-10 md:pt-14">
          <div className="flex flex-wrap items-center gap-5 sm:gap-8">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-char font-display text-[34px] font-extrabold text-accent sm:h-32 sm:w-32 sm:text-[52px]">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap gap-x-2 font-mono text-[12px] tracking-[0.14em] text-paper/60 uppercase" suppressHydrationWarning>
                <span>{isMe ? "Your profile" : "Caller"}</span>
                {seasonRank !== null && <span>· #{seasonRank} this season</span>}
                <span>· {score.settled} settled</span>
                <span className="hidden sm:inline" data-testid="record">
                  · Record {rec?.callsWon ?? 0}–{rec?.callsLost ?? 0}
                </span>
                {followers !== null && (
                  <span className="hidden sm:inline" data-testid="followers">
                    · {followers} {followers === 1 ? "follower" : "followers"}
                  </span>
                )}
              </p>
              <h1 className="display mt-1 min-w-0 text-[44px] break-all sm:text-[80px]" title={caller}>
                {name}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="score-pills">
                {(
                  [
                    ["Edge", fmtEdge(score.edgePts), score.edgePts === null ? `Needs ${MIN_SETTLED_FOR_SCORE} settled calls` : EDGE_HELP],
                    ["Contrarian", String(score.contrarian), CONTRARIAN_HELP],
                    ["Hit rate", fmtHit(score.hitRate), "Settled calls that hit"],
                  ] as [string, string, string][]
                ).map(([k, v, help]) => (
                  <span key={k} title={help} className="inline-flex items-baseline gap-2 rounded-full bg-white/10 px-3.5 py-1.5">
                    <span className="font-mono text-[10px] tracking-[0.14em] text-paper/60 uppercase">{k}</span>
                    <span className="num text-[15px] font-semibold">{v}</span>
                  </span>
                ))}
                <Dots results={score.recent.map((r) => r.result)} dark />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-3 font-mono text-[11px] text-paper/45">
                <span>{shortAddr(caller)}</span>
                {since && <span suppressHydrationWarning>since {new Date(since * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>}
                <button
                  type="button"
                  className="hover:text-paper"
                  onClick={async () => {
                    await navigator.clipboard.writeText(caller);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? "copied" : "copy"}
                </button>
                <a href={explorerAddress(caller)} target="_blank" rel="noreferrer" className="hover:text-paper">
                  explorer ↗
                </a>
              </p>
            </div>
            <div className="relative flex w-full gap-3 sm:w-auto">
              <span className="flex-1 sm:flex-none [&>button]:h-12 [&>button]:w-full [&>button]:sm:w-auto">
                <FollowButton caller={caller} dark onCount={setFollowers} />
              </span>
              <button
                type="button"
                aria-expanded={shareOpen}
                onClick={() => setShareOpen((o) => !o)}
                className="press flex h-12 items-center gap-2 rounded-full border border-paper/60 px-5 text-[15px] font-semibold hover:bg-white/10"
              >
                <Icon name="share" className="h-4 w-4" /> <span className="hidden sm:inline">Share record</span>
                <span className="sr-only sm:hidden">Share record</span>
              </button>
              <div hidden={!shareOpen} className="pop-in absolute top-full right-0 z-[60] mt-2 w-[min(92vw,420px)] rounded-2xl bg-paper p-4 text-ink shadow-[6px_6px_0_0_var(--color-accent)]">
                <RecordShare caller={caller} score={score} mine={isMe} />
              </div>
            </div>
          </div>
        </div>

        <div className="wrap grid gap-8 pt-10 pb-14 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start">
          <CopySimulation calls={calls} />
          {G2_ENABLED && (
            <div className="order-first lg:order-none">
              <CopyPanel caller={caller} callerName={name} />
            </div>
          )}
        </div>
      </section>

      <div className="wrap pt-12 pb-20">
      <div className="max-w-xl">        <section className="rounded-[28px] bg-ink p-6 text-paper sm:p-8" aria-label="Caller vault">
          <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Caller vault (token account of the caller PDA)</p>
          <p className="num mt-3 text-[40px] font-bold text-accent sm:text-[48px]" data-testid="fees">
            {fees === null ? "…" : `${n2(feeUsdc)} mUSDC`}
          </p>
          <dl className="mt-4 space-y-1.5 text-[15px]">
            {[
              [`To you (${(10_000 - feeSplitBps) / 100}%)`, `${n2(toYou)} mUSDC`],
              [`Treasury (${feeSplitBps / 100}%)`, `${n2(feeUsdc - toYou)} mUSDC`],
              ["Lifetime withdrawn", `${n2(withdrawn)} mUSDC`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-white/10 pb-1.5">
                <dt className="text-paper/70">{k}</dt>
                <dd className="num">{v}</dd>
              </div>
            ))}
          </dl>
          {isMe ? (
            <button
              type="button"
              data-testid="withdraw"
              disabled={!treasury || !fees || fees === 0n || !!busy}
              onClick={withdraw}
              className="press mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 py-4 text-[17px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-40"
            >
              {busy === "withdraw" ? "Withdrawing…" : `Withdraw ${n2(toYou)} mUSDC`}
            </button>
          ) : (
            <p className="mt-5 text-[13px] text-paper/60">Every trade on this caller&apos;s markets pays 1% here. Only the caller can withdraw.</p>
          )}
          {isMe && lpMarkets.length > 0 && (
            <div className="mt-6 border-t border-white/15 pt-4">
              <p className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Liquidity to collect</p>
              <ul className="mt-3 space-y-2">
                {lpMarkets.map((m) => {
                  const c = calls.find((x) => x.market === m);
                  return (
                    <li key={m} className="flex items-center justify-between gap-3">
                      <span className="truncate text-paper/80">{c?.headline ?? shortAddr(m)}</span>
                      <button
                        type="button"
                        data-testid="lp-collect"
                        disabled={!!busy}
                        onClick={() => collect(m)}
                        className="press shrink-0 rounded-full border border-white/30 px-4 py-1.5 text-[13px] font-medium hover:bg-white/10 disabled:opacity-40"
                      >
                        {busy === `lp:${m}` ? "Collecting…" : "Collect"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {notice && (
            <p role="status" data-testid="profile-notice" className={`mt-4 rounded-xl px-3 py-2 text-[14px] ${notice.ok ? "bg-white/10" : "bg-paper text-rust"}`}>
              {notice.text}{" "}
              {notice.sig && (
                <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
                  View transaction
                </a>
              )}
            </p>
          )}
        </section>
      </div>

      <div className="mt-12 grid grid-cols-2 border-y border-ink/15 sm:grid-cols-5">
        {[
          ["wins", String(rec?.callsWon ?? 0), "text-ink"],
          ["losses", String(rec?.callsLost ?? 0), "text-rust"],
          ["admin-settled", String(rec?.callsAdminResolved ?? 0), "text-ink/40"],
          ["hit rate", rec?.winRate != null && settled > 0 ? `${Math.round(rec.winRate * 100)}%` : "–", "text-ink"],
          ["calls made", String(rec?.callsTotal ?? 0), "text-ink"],
        ].map(([label, v, color], i) => (
          <div key={label} className={`px-1 py-6 sm:px-6 ${i > 0 ? "sm:border-l sm:border-ink/15" : ""} ${i % 2 === 1 ? "border-l border-ink/15 sm:border-l" : ""}`}>
            <p className={`display text-[56px] sm:text-[72px] ${color}`}>{v}</p>
            <p className="font-mono text-[13px] text-muted">{label}</p>
          </div>
        ))}
      </div>

      {last20.length > 0 && (
        <section className="mt-12" aria-label="Last 20 calls">
          <p className="kicker tracking-[0.1em] uppercase">Last {last20.length} calls — oldest → newest</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {last20.map((c) => (
              <Square key={c.address} call={c} />
            ))}
          </div>
          <p className="mt-3 flex flex-wrap gap-4 font-mono text-[12px] text-muted">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-ink" /> hit</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-fade" /> missed</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-ink/20" /> admin / stale</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-dashed border-ink/40" /> open</span>
          </p>
        </section>
      )}

      <section className="mt-14">
        <div role="tablist" aria-label="Calls" className="flex gap-2">
          {(["open", "settled", "stale"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`press rounded-full border px-5 py-2.5 text-[15px] capitalize ${tab === t ? "border-ink bg-ink text-paper" : "border-ink/30 hover:border-ink"}`}
            >
              {t} ({lists[t].length})
            </button>
          ))}
        </div>
        {lists[tab].length === 0 ? (
          <p className="mt-8 text-[17px] text-ink-soft">
            {calls.length === 0 ? "No calls yet." : `No ${tab} calls.`}{" "}
            {isMe && (
              <Link href="/new" className="inline-flex items-center gap-1 font-semibold text-ink underline underline-offset-4">
                Make a call <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </p>
        ) : (
          <ul className="mt-6 border-t border-rule">
            {lists[tab].map((c) => (
              <CallRow key={c.address} call={c} now={now} />
            ))}
          </ul>
        )}
      </section>
      <Kicker className="mt-10">Records are kept by the Crier program on Solana. Every call settles from Pyth; early admin-settled calls do not count.</Kicker>
      </div>
    </>
  );
}

const RANGES = [
  ["7d", "7D", 7],
  ["30d", "30D", 30],
  ["all", "ALL", 0],
] as const;

/** Page 04 v2 "If you had copied": a simulated Back of 10 per call on each settled call. */
function CopySimulation({ calls }: { calls: CallView[] }) {
  const [range, setRange] = useState<(typeof RANGES)[number][0]>("30d");
  const days = RANGES.find((r) => r[0] === range)![2];
  const since = days ? Math.floor(Date.now() / 1000) - days * 86_400 : 0;
  const sim = simulateCopy(calls, { perCall: 10, since });
  const max = Math.max(1, ...sim.bars.map((b) => Math.abs(b.pnl)));
  const sign = sim.pnl >= 0 ? "+" : "−";
  return (
    <section aria-label="If you had copied" data-testid="copy-sim">
      <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">
        If you had copied · {days ? `last ${days} days` : "all time"} · 10 per call
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <p className="flex flex-wrap items-baseline gap-x-4">
          <span className="display text-[44px] sm:text-[56px]">
            {sim.calls ? `${sign}${Math.abs(Math.round(sim.pnl)).toLocaleString("en-US")} mUSDC` : "–"}
          </span>
          <span className="font-mono text-[12px] tracking-[0.12em] text-paper/60 uppercase">
            on {sim.spent} spent · {sim.calls} {sim.calls === 1 ? "call" : "calls"}
          </span>
        </p>
        <div role="tablist" aria-label="Range" className="flex rounded-full bg-white/10 p-1">
          {RANGES.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={range === k} onClick={() => setRange(k)} className={`min-h-9 rounded-full px-3.5 font-mono text-[12px] ${range === k ? "bg-char text-paper" : "text-paper/70 hover:text-paper"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {sim.bars.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-white/20 px-5 py-10 text-center text-paper/60">No settled calls in this range.</p>
      ) : (
        <div className="mt-6 flex h-44 items-end gap-1.5 border-b border-white/20 sm:h-48">
          {sim.bars.slice(-40).map((b, i) => (
            <Link
              key={b.call}
              href={`/c/${b.call}`}
              title={`${b.headline}: ${b.pnl >= 0 ? "+" : "−"}${Math.abs(b.pnl).toFixed(2)} mUSDC`}
              className={`grow-up min-w-1 flex-1 rounded-t-sm ${b.pnl >= 0 ? "bg-[#6fd39b]" : "bg-rust"}`}
              style={{ height: `${Math.max(6, (Math.abs(b.pnl) / max) * 100)}%`, ["--i" as string]: i }}
            />
          ))}
        </div>
      )}
      <p className="mt-3 text-[13px] text-paper/60">
        Simulated at each call’s opening odds after the 2% swap fee, without price impact. Past results aren’t future results. Off-chain estimate.
      </p>
    </section>
  );
}
