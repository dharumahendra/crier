"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { buildSettleIxs, decodeMarket, type PortfolioPosition } from "@crier/core";
import { getClients } from "@/lib/clients";
import { explorerTx, G2_ENABLED } from "@/lib/env";
import { CopyVaultList } from "@/components/CopyVaultList";
import { friendlyError } from "@/lib/txError";
import { useActiveWallet } from "@/wallet/WalletContext";
import { usePortfolio } from "@/components/usePortfolio";
import { fmtPnl, pnlTone, usePnl } from "@/components/usePnl";
import { TelegramLink } from "@/components/TelegramLink";
import { useNow } from "@/components/hooks";
import { hms } from "@/components/format";
import { SideChip } from "@/components/Social";
import { ArrowUpRight, Check, CheckCircle, Close, Kicker, Star } from "@/components/ui";

type Tab = "open" | "claimable" | "settled";
const n2 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tok = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

function Holding({ p }: { p: PortfolioPosition }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {p.yes > 0 && (
        <span className="flex items-center gap-1.5">
          <SideChip side="back" />
          <span className="num text-[14px]">{tok(p.yes)} YES</span>
        </span>
      )}
      {p.no > 0 && (
        <span className="flex items-center gap-1.5">
          <SideChip side="fade" />
          <span className="num text-[14px]">{tok(p.no)} NO</span>
        </span>
      )}
    </span>
  );
}

function Row({ p, now, pnl }: { p: PortfolioPosition; now: number; pnl?: number }) {
  const status =
    p.status === "live" ? (
      <span suppressHydrationWarning>{hms(p.endTs, now)}</span>
    ) : p.status === "settling" ? (
      "Settling"
    ) : p.status === "won" ? (
      <span className="font-bold text-ok">Won · {n2(p.claimableUsdc)} mUSDC to claim</span>
    ) : p.status === "lost" ? (
      <span className="text-muted">Missed · 0</span>
    ) : (
      <span className="text-muted">Awaiting settlement</span>
    );
  return (
    <li className="border-b border-rule">
      <Link
        href={`/c/${p.call}`}
        data-testid="position-row"
        className="row-fill group my-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 hover:text-paper md:px-5"
      >
        <span className="display truncate text-[28px] sm:text-[36px]">{p.headline}</span>
        <ArrowUpRight className="row-arrow h-6 w-6 justify-self-end group-hover:text-accent" />
        <Holding p={p} />
        <span className="num text-right text-[14px] group-hover:text-paper">
          {p.status === "live" && p.valueUsdc !== null && <span className="mr-3">≈ {n2(p.valueUsdc)} mUSDC</span>}
          {pnl !== undefined && (
            <span className={`mr-3 font-bold ${pnlTone(pnl)} group-hover:text-paper`} data-testid="position-pnl" title="mUSDC out + value now − mUSDC in">
              {fmtPnl(pnl)}
            </span>
          )}
          {status}
        </span>
      </Link>
    </li>
  );
}

type Step = { call: string; headline: string; state: "waiting" | "sending" | "done" | "failed"; sig?: string; error?: string };

function ClaimSheet({ steps, onClose }: { steps: Step[]; onClose: () => void }) {
  const finished = steps.every((s) => s.state === "done" || s.state === "failed");
  const done = steps.filter((s) => s.state === "done").length;
  const failed = steps.length - done;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => finished && e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [finished, onClose]);
  const current = steps.findIndex((s) => s.state === "sending");
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60 backdrop-blur-[6px]" onClick={finished ? onClose : undefined} aria-hidden />
      <div role="dialog" aria-modal="true" aria-live="polite" data-testid="claim-sheet" className="rise-in relative z-[61] w-full max-w-[560px] rounded-[28px] bg-ink px-6 pt-8 pb-7 text-paper sm:px-10">
        <h2 className="display text-[30px] leading-tight sm:text-[38px]">
          {!finished
            ? `Claiming ${current + 1} of ${steps.length}`
            : failed === 0
              ? `Claimed ${done} ${done === 1 ? "call" : "calls"}`
              : `${done} claimed, ${failed} failed`}
        </h2>
        <ul className="mt-6 space-y-3 font-mono text-[14px]" data-testid="claim-steps">
          {steps.map((s) => (
            <li key={s.call} className="flex items-center gap-3">
              {s.state === "done" ? (
                <CheckCircle className="h-5 w-5 shrink-0 text-paper" />
              ) : s.state === "failed" ? (
                <Close className="h-5 w-5 shrink-0 text-fade" />
              ) : s.state === "sending" ? (
                <span className="spin h-5 w-5 shrink-0 rounded-full border-2 border-accent border-t-transparent" />
              ) : (
                <span className="h-5 w-5 shrink-0 rounded-full border border-paper/30" />
              )}
              <span className="min-w-0 flex-1 truncate">{s.headline}</span>
              {s.sig && (
                <a href={explorerTx(s.sig)} target="_blank" rel="noreferrer" className="shrink-0 text-paper/70 underline underline-offset-2 hover:text-paper">
                  tx ↗
                </a>
              )}
              {s.error && <span className="shrink-0 text-fade">{s.error}</span>}
            </li>
          ))}
        </ul>
        {finished && (
          <button type="button" onClick={onClose} className="press mt-7 w-full rounded-2xl bg-paper py-4 text-[17px] font-semibold text-ink hover:bg-paper-deep">
            {failed > 0 ? "Close (retry the failed ones later)" : "Done"}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** A1: every position of the active wallet, with one-tap Claim all. */
export function PortfolioClient() {
  const wallet = useActiveWallet();
  const now = useNow();
  const { owner, positions, totals, loading, error, reload } = usePortfolio();
  const pnl = usePnl(owner, positions);
  const [tab, setTab] = useState<Tab>("open");
  const [steps, setSteps] = useState<Step[] | null>(null);

  const lists = {
    open: positions?.filter((p) => p.status === "live" || p.status === "settling") ?? [],
    claimable: positions?.filter((p) => p.claimableUsdc > 0) ?? [],
    settled: positions?.filter((p) => p.status === "lost" || p.status === "stale") ?? [],
  };
  useEffect(() => {
    if (lists.claimable.length > 0 && lists.open.length === 0) setTab("claimable");
    // Only on first load of a wallet's positions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, positions === null]);

  const claimAll = async () => {
    const todo = lists.claimable;
    if (!wallet.publicKey || todo.length === 0) return;
    const list: Step[] = todo.map((p) => ({ call: p.call, headline: p.headline, state: "waiting" }));
    const update = (i: number, s: Partial<Step>) => {
      list[i] = { ...list[i], ...s };
      setSteps([...list]);
    };
    setSteps([...list]);
    for (const [i, p] of todo.entries()) {
      update(i, { state: "sending" });
      try {
        const info = await wallet.connection.getAccountInfo(new PublicKey(p.market));
        if (!info) throw new Error("market not found");
        const ixs = await buildSettleIxs(getClients(), { signer: wallet.publicKey, market: new PublicKey(p.market), marketState: decodeMarket(info.data) });
        const sig = await wallet.send(ixs);
        update(i, { state: "done", sig });
      } catch (e) {
        update(i, { state: "failed", error: friendlyError(e).slice(0, 60) });
      }
    }
    await Promise.all([reload(), wallet.refresh()]);
  };

  const tabs: [Tab, string, number][] = [
    ["open", "Open", lists.open.length],
    ["claimable", "Claimable", lists.claimable.length],
    ["settled", "Settled", lists.settled.length],
  ];
  const shown = lists[tab];

  return (
    <div className="wrap pt-8 pb-20 md:pt-12">
      <Kicker n="me">Portfolio</Kicker>
      <h1 className="display mt-4 text-[64px] md:text-[120px]">Portfolio</h1>

      {!owner ? (
        <Empty text="Connect a wallet or trade once with the instant wallet: your positions show up here." />
      ) : (
        <div className="mt-10 grid gap-10 lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start">
          <section aria-label="Summary" className="rounded-[28px] bg-ink p-6 text-paper sm:p-8 lg:sticky lg:top-28" data-testid="portfolio-summary">
            <dl className="space-y-5">
              <div>
                <dt className="font-mono text-[11px] tracking-[0.12em] text-paper/60 uppercase">Value now</dt>
                <dd className="num mt-1 text-[40px] font-bold sm:text-[44px]">
                  {totals ? n2(totals.valueUsdc) : "…"}
                  <span className="ml-2 text-[18px] font-normal text-paper/60">mUSDC</span>
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-white/10 pt-4">
                <dt className="text-paper/70">Claimable</dt>
                <dd
                  className={`num font-bold ${totals && totals.claimableUsdc > 0 ? "rounded-full bg-ok px-3 py-0.5 text-paper" : ""}`}
                  data-testid="claimable-total"
                >
                  {totals ? `${n2(totals.claimableUsdc)} mUSDC` : "…"}
                </dd>
              </div>
              <div className="border-t border-white/10 pt-4" data-testid="pnl-total">
                <div className="flex justify-between gap-4">
                  <dt className="text-paper/70">P&amp;L, all time</dt>
                  <dd className={`num font-bold ${pnl ? pnlTone(pnl.total) : ""}`}>{pnl ? `${fmtPnl(pnl.total)} mUSDC` : "…"}</dd>
                </div>
                {pnl && (
                  <p className="num mt-1 text-right text-[12px] text-paper/55">
                    {fmtPnl(pnl.held)} on positions held · {fmtPnl(pnl.closed)} closed
                  </p>
                )}
              </div>
              <div className="flex justify-between gap-4 border-t border-white/10 pt-4">
                <dt className="text-paper/70">Open positions</dt>
                <dd className="num">{totals ? totals.open : "…"}</dd>
              </div>
            </dl>
            <button
              type="button"
              data-testid="claim-all"
              disabled={!totals || totals.claimable === 0 || !!steps}
              onClick={claimAll}
              className="press mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-ok px-5 py-4 text-[17px] font-semibold text-paper disabled:opacity-40"
            >
              <Check className="h-5 w-5" />
              {totals && totals.claimable > 0 ? `Claim all ${totals.claimable}` : "Nothing to claim"}
            </button>
            <p className="mt-4 text-[13px] text-paper/60">Values are marked at the current odds, before the 2% sell fee. Settled wins pay 1 mUSDC per token.</p>
            <TelegramLink />
            {G2_ENABLED && <CopyVaultList />}
            <Link href={`/u/${owner}`} className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[15px] hover:text-accent">
              Your calls and fees <span aria-hidden>→</span>
            </Link>
          </section>

          <div>
            <div role="tablist" aria-label="Positions" className="no-scrollbar flex gap-6 overflow-x-auto border-b border-ink/15">
              {tabs.map(([id, label, count]) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`display -mb-px shrink-0 border-b-[3px] pb-3 text-[22px] sm:text-[26px] ${tab === id ? "border-accent" : "border-transparent text-muted hover:text-ink"}`}
                >
                  {label}
                  {count > 0 && <span className="num ml-1.5 text-[14px] align-top">{count}</span>}
                </button>
              ))}
            </div>
            {error && <p className="mt-4 rounded-2xl bg-paper-deep px-4 py-3 text-[14px]">Couldn&apos;t read your positions. Retrying…</p>}
            {loading ? (
              <ul className="mt-4 space-y-3" aria-label="Loading positions">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="h-20 animate-pulse rounded-2xl bg-paper-deep" />
                ))}
              </ul>
            ) : shown.length === 0 ? (
              <Empty
                text={
                  tab === "open"
                    ? "No open positions. Back or Fade a live call to start."
                    : tab === "claimable"
                      ? "Nothing to claim right now. Wins land here when a call settles."
                      : "Settled positions you still hold show up here."
                }
              />
            ) : (
              <ul className="mt-2">
                {shown.map((p) => (
                  <Row key={p.call} p={p} now={now} pnl={pnl?.byMarket.get(p.market)} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {steps && <ClaimSheet steps={steps} onClose={() => setSteps(null)} />}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-10 flex flex-col items-start gap-5" data-testid="portfolio-empty">
      <Star className="h-14 w-14 text-accent" />
      <p className="max-w-md text-[18px] text-ink-soft">{text}</p>
      <Link href="/#live" className="press rounded-full bg-ink px-6 py-3 text-[16px] font-semibold text-paper">
        See live calls
      </Link>
    </div>
  );
}
