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
import { ArrowRight, Kicker, Star } from "@/components/ui";
import { ScorePills } from "@/components/Score";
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
  const rank = data
    ? Object.values(data.callers)
        .sort((a, b) => b.callsWon - a.callsWon || (b.winRate ?? 0) - (a.winRate ?? 0))
        .findIndex((r) => r.caller === caller) + 1
    : 0;
  const lists: Record<Tab, CallView[]> = {
    open: calls.filter((c) => c.phase === "live" || c.phase === "resolvable"),
    settled: calls.filter((c) => c.phase === "resolved"),
    stale: calls.filter((c) => c.phase === "stale" || c.phase === "voidable"),
  };
  const last20 = [...calls].sort((a, b) => a.createdTs - b.createdTs).slice(-20);

  return (
    <div className="wrap pt-8 pb-20 md:pt-12">
      <p className="kicker flex flex-wrap items-center gap-2">
        <span>(caller) {shortAddr(caller)}</span>·
        <button
          type="button"
          className="underline-offset-2 hover:text-ink hover:underline"
          onClick={async () => {
            await navigator.clipboard.writeText(caller);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "copied" : "copy"}
        </button>
        ·
        <a href={explorerAddress(caller)} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-ink hover:underline">
          explorer ↗
        </a>
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-5 sm:gap-8">
            <span className="relative grid h-24 w-24 shrink-0 place-items-center rounded-full bg-ink font-display text-3xl font-extrabold text-paper sm:h-36 sm:w-36 sm:text-5xl">
              {caller.slice(0, 2).toUpperCase()}
              <Star className="absolute top-0 right-0 h-7 w-7 text-accent sm:h-10 sm:w-10" />
            </span>
            <h1 className="display min-w-0 text-[56px] break-all sm:text-[96px] xl:text-[120px]" title={caller}>
              {name}
            </h1>
          </div>
          <p className="mt-6 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[13px] tracking-wide uppercase" suppressHydrationWarning>
            {isMe && <span className="text-accent">Your profile /</span>}
            {since && <span>Caller since {new Date(since * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} /</span>}
            <span>{lists.open.length} open {lists.open.length === 1 ? "call" : "calls"} /</span>
            <span data-testid="record">
              Record {rec?.callsWon ?? 0}–{rec?.callsLost ?? 0}
            </span>
            {rank > 0 && rank <= 5 && <span className="text-accent">/ Top {rank === 1 ? "caller" : `${rank} by wins`}</span>}
            {followers !== null && <span data-testid="followers">/ {followers} {followers === 1 ? "follower" : "followers"}</span>}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <FollowButton caller={caller} onCount={setFollowers} />
            <ScorePills score={score} />
          </div>
          <div className="mt-5">
            <RecordShare caller={caller} score={score} mine={isMe} />
          </div>
          {G2_ENABLED && <CopyPanel caller={caller} callerName={name} />}
        </div>

        <section className="rounded-[28px] bg-ink p-6 text-paper sm:p-8" aria-label="Caller vault">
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
  );
}
