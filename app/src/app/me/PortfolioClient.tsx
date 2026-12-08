"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { buildSettleIxs, decodeMarket, type PortfolioPosition } from "@crier/core";
import { getClients } from "@/lib/clients";
import { explorerAddress, explorerTx, G2_ENABLED } from "@/lib/env";
import { CopyVaultList } from "@/components/CopyVaultList";
import { friendlyError } from "@/lib/txError";
import { useActiveWallet } from "@/wallet/WalletContext";
import { usePortfolio } from "@/components/usePortfolio";
import { fmtPnl, usePnl } from "@/components/usePnl";
import { useTelegram } from "@/components/useTelegram";
import { useSeasonStanding } from "@/components/useSeasonRank";
import { useNow } from "@/components/hooks";
import { hms, shortAddr } from "@/components/format";
import { SidePill, UpdatedAgo } from "@/components/kit";
import { Icon, Star } from "@/components/ui";

type Tab = "open" | "claimable" | "settled";
const n2 = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tok = (v: number) => v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pnlColor = (v: number) => (v > 0 ? "text-[#6fd39b]" : v < 0 ? "text-fade" : "text-paper/70");

function Row({ p, now, pnl, onClaim, claiming }: { p: PortfolioPosition; now: number; pnl?: number; onClaim?: () => void; claiming: boolean }) {
  const side = p.yes >= p.no ? "back" : "fade";
  const shares = Math.max(p.yes, p.no);
  const sub =
    p.status === "live" ? (
      <span suppressHydrationWarning>ends in {hms(p.endTs, now)}</span>
    ) : p.status === "settling" ? (
      "settling…"
    ) : p.status === "won" ? (
      <span className="text-[#6fd39b]">settled ✓ won</span>
    ) : p.status === "lost" ? (
      "settled · missed"
    ) : (
      "awaiting settlement"
    );
  const value = p.status === "won" ? p.claimableUsdc : p.status === "live" ? p.valueUsdc : p.status === "lost" ? 0 : null;
  return (
    <li className="border-b border-white/12">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-4 md:grid-cols-[minmax(0,1fr)_90px_90px_120px_130px]">
        <Link href={`/c/${p.call}`} data-testid="position-row" className="min-w-0 hover:text-accent">
          <span className="block truncate text-[17px] font-semibold">{p.headline}</span>
          <span className="font-mono text-[11px] tracking-[0.06em] text-paper/55">
            {sub}
            {pnl !== undefined && (
              <>
                {" · P&L "}
                <span className={pnlColor(pnl)} data-testid="position-pnl" title="mUSDC out + value now − mUSDC in">
                  {fmtPnl(pnl)}
                </span>
              </>
            )}
          </span>
        </Link>
        <span className="hidden md:block">
          <SidePill side={side} />
        </span>
        <span className="num hidden font-mono text-[14px] md:block">{tok(shares)}</span>
        <span className={`num text-right text-[18px] font-bold md:text-left ${p.status === "won" ? "text-[#6fd39b]" : ""}`}>
          {value === null ? "–" : p.status === "won" ? `+${n2(value)}` : `≈ ${n2(value)}`}
        </span>
        <span className="col-span-2 md:col-span-1 md:text-right">
          {onClaim && (
            <button
              type="button"
              disabled={claiming}
              onClick={onClaim}
              className="press inline-flex min-h-11 items-center gap-2 rounded-full bg-paper px-5 text-[15px] font-semibold text-ink disabled:bg-white/10 disabled:text-paper/60"
            >
              {claiming ? (
                <>
                  <Icon name="spinner" className="h-4 w-4" /> Claiming…
                </>
              ) : (
                "Claim"
              )}
            </button>
          )}
        </span>
      </div>
    </li>
  );
}

/* ---------------- O3 claim sheet ---------------- */

type Step = { call: string; market: string; headline: string; amount: number; state: "waiting" | "sending" | "done" | "failed"; sig?: string; error?: string };

function Confetti() {
  const colors = ["var(--color-accent)", "var(--color-fade)", "var(--color-ok)"];
  return (
    <span aria-hidden className="pointer-events-none absolute top-16 left-1/2">
      {Array.from({ length: 40 }, (_, i) => {
        const a = (i / 40) * Math.PI * 2;
        const r = 90 + (i % 5) * 30;
        return (
          <span
            key={i}
            className="confetti"
            style={{ background: colors[i % 3], animationDuration: "1.2s", ["--dx" as string]: `${Math.cos(a) * r}px`, ["--dy" as string]: `${Math.sin(a) * r * 0.6}px` }}
          />
        );
      })}
    </span>
  );
}

function ClaimSheet({ steps, balance, onConfirm, onRetry, onClose }: { steps: Step[]; balance: number | null; onConfirm: () => void; onRetry: () => void; onClose: () => void }) {
  const total = steps.reduce((a, s) => a + s.amount, 0);
  const started = steps.some((s) => s.state !== "waiting");
  const running = steps.some((s) => s.state === "sending");
  const finished = started && !running && steps.every((s) => s.state === "done" || s.state === "failed");
  const done = steps.filter((s) => s.state === "done");
  const failed = steps.filter((s) => s.state === "failed");
  const phase = !started ? "review" : !finished ? "signing" : failed.length ? "partial" : "success";
  const current = steps.findIndex((s) => s.state === "sending");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => !running && e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [running, onClose]);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("[data-primary]")?.focus();
  }, [phase]);

  const icon = (s: Step) =>
    s.state === "done" ? (
      <Icon name="checkCircle" className="h-5 w-5 shrink-0 text-ok" />
    ) : s.state === "failed" ? (
      <Icon name="xCircle" className="h-5 w-5 shrink-0 text-rust" />
    ) : s.state === "sending" ? (
      <Icon name="spinner" className="h-5 w-5 shrink-0 text-ink-soft" />
    ) : (
      <span className="h-5 w-5 shrink-0 rounded-full border-2 border-ink/40" />
    );
  const doneSum = done.reduce((a, s) => a + s.amount, 0);
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60" onClick={running ? undefined : onClose} aria-hidden />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-live="polite"
        aria-labelledby="claim-title"
        data-testid="claim-sheet"
        className="sheet-in sm-popup relative w-full overflow-hidden rounded-t-[28px] bg-paper px-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink sm:max-w-[400px] sm:rounded-[28px]"
      >
        {phase === "success" && <Confetti />}
        <h2 id="claim-title" className={`display ${phase === "success" ? "mt-10 text-[40px] text-ok" : "text-[30px]"}`}>
          {phase === "review"
            ? `Claim ${n2(total)} mUSDC`
            : phase === "signing"
              ? "Claiming…"
              : phase === "partial"
                ? `${done.length} of ${steps.length} claimed`
                : `+${n2(doneSum)} mUSDC`}
        </h2>
        {phase === "review" && (
          <p className="mt-2 text-[15px] text-ink-soft">
            {steps.length} settled {steps.length === 1 ? "win" : "wins"}. One transaction per call — your wallet asks {steps.length === 1 ? "once" : `${steps.length} times`}.
          </p>
        )}
        {phase === "signing" && (
          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/10">
            <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((current + 0.5) / steps.length) * 100}%` }} />
          </div>
        )}
        {phase === "partial" && (
          <p className="mt-4 flex gap-2 rounded-2xl border-2 border-rust px-4 py-3 text-[14px] text-rust" role="alert">
            <Icon name="warning" className="h-5 w-5 shrink-0" />
            {failed[0].headline} failed: {failed[0].error ?? "try again"}. Nothing was lost.
          </p>
        )}
        {phase === "success" && (
          <p className="mt-2 text-[15px] text-ink-soft">
            Claimed {done.length} {done.length === 1 ? "call" : "calls"}. Sent to your wallet{balance !== null ? `. Balance ${n2(balance)}.` : "."}
          </p>
        )}
        <ul className="mt-5 divide-y divide-rule border-t-2 border-ink" data-testid="claim-steps">
          {steps.map((s) => (
            <li key={s.call} className="flex items-center gap-3 py-3">
              {icon(s)}
              <span className="min-w-0 flex-1 truncate text-[16px] font-medium">{s.headline}</span>
              <span className={`num font-mono text-[14px] ${s.state === "failed" ? "text-rust" : "text-ok"}`}>+{n2(s.amount)}</span>
            </li>
          ))}
        </ul>
        {phase === "review" && (
          <button type="button" data-primary data-testid="claim-confirm" onClick={onConfirm} className="press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-ink hover:bg-accent-deep">
            <Icon name="coins" className="h-5 w-5" /> Claim all
          </button>
        )}
        {phase === "signing" && (
          <button type="button" disabled className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-paper-deep text-[17px] font-semibold text-ink-soft">
            <Icon name="spinner" className="h-5 w-5" /> Approve in wallet…
          </button>
        )}
        {phase === "partial" && (
          <div className="mt-5 space-y-2">
            <button type="button" data-primary onClick={onRetry} className="press flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-[17px] font-semibold text-paper">
              <Icon name="refund" className="h-5 w-5" /> Retry {failed.length} {failed.length === 1 ? "claim" : "claims"}
            </button>
            <button type="button" onClick={onClose} className="min-h-11 w-full text-[15px] text-ink-soft hover:text-ink">
              Close
            </button>
          </div>
        )}
        {phase === "success" && (
          <div className="mt-4 flex items-center justify-between">
            {done[0]?.sig ? (
              <a href={explorerTx(done[0].sig)} target="_blank" rel="noreferrer" className="text-[15px] font-semibold hover:underline">
                View transaction{done.length > 1 ? "s" : ""} ↗
              </a>
            ) : (
              <span />
            )}
            <button type="button" data-primary onClick={onClose} className="min-h-11 px-2 text-[16px] font-semibold text-accent hover:underline">
              Done
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- Side cards ---------------- */

function TelegramCard() {
  const { state, busy, link, pending } = useTelegram();
  const [copied, setCopied] = useState(false);
  if (!state?.enabled) return null;
  return (
    <section id="telegram" aria-label="Telegram alerts" className="scroll-mt-32 rounded-[22px] border-2 border-paper/80 p-6" data-testid="telegram-link">
      <p className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.16em] uppercase">
        <Icon name="send" className="h-4 w-4 text-accent" /> Telegram alerts
      </p>
      {state.linked ? (
        <p className="mt-3 text-[15px] text-paper/80">Linked. Send /stop to {state.bot ? `@${state.bot}` : "the bot"} to mute.</p>
      ) : (
        <>
          <p className="mt-3 text-[15px] text-paper/80">Get a ping when a call you hold settles, or a caller you follow posts.</p>
          {pending ? (
            <div className="mt-4 space-y-3" data-testid="telegram-pending">
              <a
                href={pending.url}
                target="_blank"
                rel="noreferrer"
                className="press flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-semibold text-ink hover:bg-accent-deep"
                data-testid="telegram-open"
              >
                <Icon name="send" className="h-4 w-4" /> Open {state.bot ? `@${state.bot}` : "Telegram"}
              </a>
              <p className="text-[13px] text-paper/70">Tap Start in the bot. This page updates by itself once it is linked. The link works for 10 minutes.</p>
              <p className="text-[13px] text-paper/70">If Telegram does not open, send this message to {state.bot ? `@${state.bot}` : "the bot"}:</p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(pending.command).then(() => setCopied(true));
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl bg-char px-4 py-3 text-left"
              >
                <code className="num min-w-0 truncate text-[13px]">{pending.command}</code>
                <span className="shrink-0 font-mono text-[11px] tracking-[0.12em] text-accent uppercase">{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => void link()} className="press mt-4 h-12 w-full rounded-full bg-char text-[15px] font-semibold hover:bg-white/15 disabled:opacity-50">
              {busy ? "Waiting for your wallet…" : `Connect ${state.bot ? `@${state.bot}` : "Telegram"}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function SeasonCard({ owner }: { owner: string }) {
  const s = useSeasonStanding(owner);
  return (
    <Link href="/season" className="press flex items-center gap-4 rounded-[22px] bg-accent px-6 py-5 text-ink hover:bg-accent-deep">
      <span className="display text-[34px]">{s ? `#${s.rank}` : "—"}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold">Your season</span>
        <span className="block font-mono text-[11px] tracking-[0.1em] uppercase">
          {s ? `${s.score} · ${s.board}` : "Not ranked yet · 3 trades to qualify"}
        </span>
      </span>
      <Icon name="chevronRight" className="h-5 w-5" />
    </Link>
  );
}

/* ---------------- Page ---------------- */

/** Page 07: every position of the active wallet, with one-tap Claim all (O3). */
export function PortfolioClient() {
  const wallet = useActiveWallet();
  const now = useNow();
  const { owner, positions, totals, loading, error, at, reload } = usePortfolio();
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

  const open = (ps: PortfolioPosition[]) => setSteps(ps.map((p) => ({ call: p.call, market: p.market, headline: p.headline, amount: p.claimableUsdc, state: "waiting" })));

  const run = useCallback(
    async (only?: Set<string>) => {
      if (!wallet.publicKey || !steps) return;
      const list = [...steps];
      const update = (i: number, s: Partial<Step>) => {
        list[i] = { ...list[i], ...s };
        setSteps([...list]);
      };
      for (const [i, st] of list.entries()) {
        if (only ? !only.has(st.call) : st.state === "done") continue;
        update(i, { state: "sending", error: undefined });
        try {
          const info = await wallet.connection.getAccountInfo(new PublicKey(st.market));
          if (!info) throw new Error("market not found");
          const ixs = await buildSettleIxs(getClients(), { signer: wallet.publicKey, market: new PublicKey(st.market), marketState: decodeMarket(info.data) });
          const sig = await wallet.send(ixs);
          update(i, { state: "done", sig });
        } catch (e) {
          update(i, { state: "failed", error: friendlyError(e).slice(0, 80) });
        }
      }
      await Promise.all([reload(), wallet.refresh()]);
    },
    [steps, wallet, reload],
  );

  const tabs: [Tab, string, number][] = [
    ["open", "Open", lists.open.length],
    ["claimable", "Claimable", lists.claimable.length],
    ["settled", "Settled", lists.settled.length],
  ];
  const shown = lists[tab];
  const claimingSet = new Set(steps?.filter((s) => s.state === "sending").map((s) => s.call) ?? []);

  return (
    <div className="bg-ink text-paper">
      <div className="wrap pt-10 pb-20 md:pt-14">
        <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">
          Portfolio
          {owner && (
            <>
              {" · "}
              <a href={explorerAddress(owner)} target="_blank" rel="noreferrer" className="hover:underline">
                {shortAddr(owner)}
              </a>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h1 className="display mt-3 text-[56px] md:text-[96px]">Your positions.</h1>
          {owner && <UpdatedAgo at={at} staleAfter={60} error={error} onRetry={() => void reload()} className="mb-3 !text-paper/60" />}
        </div>

        {!owner ? (
          <Empty text="Connect a wallet or trade once with the instant wallet: your positions show up here." />
        ) : (
          <>
            <section
              aria-label="Summary"
              data-testid="portfolio-summary"
              className="mt-8 grid grid-cols-2 gap-6 rounded-[24px] bg-char p-6 sm:p-8 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-center"
            >
              {(
                [
                  ["Value now", totals ? n2(totals.valueUsdc) : "…", `mUSDC · ${totals?.open ?? 0} open`, "", undefined],
                  ["Claimable", totals ? n2(totals.claimableUsdc) : "…", `${totals?.claimable ?? 0} settled wins`, "text-fade", "claimable-total"],
                  ["All-time P&L", pnl ? fmtPnl(pnl.total) : "…", pnl ? `${fmtPnl(pnl.held)} held · ${fmtPnl(pnl.closed)} closed` : "", pnl ? pnlColor(pnl.total) : "", "pnl-total"],
                  ["Open positions", totals ? String(totals.open) : "…", `across ${lists.open.length} ${lists.open.length === 1 ? "call" : "calls"}`, "", undefined],
                ] as [string, string, string, string, string | undefined][]
              ).map(([k, v, sub, color, id]) => (
                <div key={k} data-testid={id}>
                  <p className="font-mono text-[10px] tracking-[0.16em] text-paper/55 uppercase">{k}</p>
                  <p className={`display mt-2 text-[34px] sm:text-[40px] ${color}`}>
                    {v}
                    {id === "pnl-total" && <span className="sr-only"> mUSDC</span>}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-paper/55">{sub}</p>
                </div>
              ))}
              <button
                type="button"
                data-testid="claim-all"
                disabled={!totals || totals.claimable === 0 || !!steps}
                onClick={() => open(lists.claimable)}
                className="press col-span-2 flex h-14 items-center justify-center gap-2 rounded-full bg-accent px-7 text-[17px] font-semibold text-ink hover:bg-accent-deep disabled:bg-white/10 disabled:text-paper/50 lg:col-span-1"
              >
                <Icon name="coins" className="h-5 w-5" />
                {totals && totals.claimable > 0 ? `Claim all · ${n2(totals.claimableUsdc)}` : "Nothing to claim"}
              </button>
            </section>

            <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
              <div>
                <div role="tablist" aria-label="Positions" className="no-scrollbar flex gap-8 overflow-x-auto border-b border-white/15">
                  {tabs.map(([id, label, count]) => (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={tab === id}
                      onClick={() => setTab(id)}
                      className={`display -mb-px flex shrink-0 items-center gap-2 border-b-[3px] pb-3 text-[22px] sm:text-[26px] ${tab === id ? "border-paper" : "border-transparent text-paper/55 hover:text-paper"}`}
                    >
                      {label}
                      <span className={`num rounded-full px-2 py-0.5 font-mono text-[11px] ${id === "claimable" && count > 0 ? "bg-ok text-paper" : "bg-white/12"}`}>{count}</span>
                    </button>
                  ))}
                </div>
                <div className="hidden grid-cols-[minmax(0,1fr)_90px_90px_120px_130px] gap-x-4 border-b border-white/12 py-3 font-mono text-[10px] tracking-[0.16em] text-paper/55 uppercase md:grid">
                  <span>Call</span>
                  <span>Side</span>
                  <span>Shares</span>
                  <span>{tab === "claimable" ? "Payout" : "Value"}</span>
                  <span />
                </div>
                {error && !positions && <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-[14px]">Couldn&apos;t read your positions. Retrying…</p>}
                {loading ? (
                  <ul className="mt-4 space-y-3" aria-label="Loading positions">
                    {[0, 1, 2].map((i) => (
                      <li key={i} className="h-16 animate-pulse rounded-2xl bg-white/8" />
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
                  <ul>
                    {shown.map((p) => (
                      <Row
                        key={p.call}
                        p={p}
                        now={now}
                        pnl={pnl?.byMarket.get(p.market)}
                        claiming={claimingSet.has(p.call)}
                        onClaim={p.claimableUsdc > 0 ? () => open([p]) : undefined}
                      />
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-[13px] text-paper/55">Values are marked at the current odds, before the 2% sell fee. Settled wins pay 1 mUSDC per token.</p>
              </div>

              <aside className="space-y-4">
                {G2_ENABLED && <CopyVaultList />}
                <TelegramCard />
                <SeasonCard owner={owner} />
                <Link href={`/u/${owner}`} className="flex items-center justify-between rounded-[22px] border border-white/15 px-6 py-4 text-[15px] hover:border-paper">
                  Your calls and fees <Icon name="chevronRight" className="h-4 w-4" />
                </Link>
              </aside>
            </div>
          </>
        )}
      </div>
      {steps && (
        <ClaimSheet
          steps={steps}
          balance={wallet.balances?.usdc ?? null}
          onConfirm={() => void run()}
          onRetry={() => void run(new Set(steps.filter((s) => s.state === "failed").map((s) => s.call)))}
          onClose={() => setSteps(null)}
        />
      )}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="mt-10 flex flex-col items-start gap-5" data-testid="portfolio-empty">
      <Star className="h-14 w-14 text-accent" />
      <p className="max-w-md text-[18px] text-paper/75">{text}</p>
      <Link href="/#live" className="press rounded-full bg-paper px-6 py-3 text-[16px] font-semibold text-ink">
        See live calls
      </Link>
    </div>
  );
}
