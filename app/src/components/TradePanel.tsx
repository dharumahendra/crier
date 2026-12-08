"use client";
import { useEffect, useMemo, useState } from "react";
import { ComputeBudgetProgram, PublicKey, type TransactionInstruction } from "@solana/web3.js";
import {
  FEEDS,
  buildBuyIxs,
  buildResolveIx,
  buildSellIx,
  buildSettleIxs,
  decodeMarket,
  quoteBuy,
  quoteSellBySim,
  toUsdc,
  yesPrice,
  type CallView,
  type MarketState,
  type SellQuote,
  type Side,
} from "@crier/core";
import { getClients } from "@/lib/clients";
import { explorerTx } from "@/lib/env";
import { friendlyError, isSlippage } from "@/lib/txError";
import { useActiveWallet } from "@/wallet/WalletContext";
import { SignerNote } from "@/wallet/SignerNote";
import { pendingButtonLabel } from "@/wallet/state";
import { useMarket, usePosition } from "./useMarket";
import { mUsdc, pct, usd } from "./format";
import { SELL_PORTIONS, sellPortion, type SellPortion } from "@/lib/portion";
import { opposingHolding } from "@/lib/opposite";
import { OddsBar } from "./OddsBar";
import { ShareActions, useShare } from "./ShareBar";
import { TxSheet, type TxState } from "./TxSheet";
import { toast } from "./Toast";
import { ArrowRight, Icon } from "./ui";

const PRESETS = [1, 5, 20];
const fmtTok = (raw: bigint | number) => toUsdc(raw).toLocaleString("en-US", { maximumFractionDigits: 2 });
const n2 = (v: number) => (Math.ceil(v * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const cents = (p: number) => `${Math.round(p * 100)}¢`;
const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

type Notice = { kind: "ok" | "error"; text: string; sig?: string } | null;

function NoticeLine({ notice, shake }: { notice: Notice; shake: number }) {
  if (!notice) return null;
  return (
    <p
      key={shake}
      role="status"
      data-testid="trade-notice"
      className={`mt-4 rounded-2xl px-4 py-3 text-[14px] leading-snug ${
        notice.kind === "ok" ? "bg-ink/10" : "shake bg-paper text-rust"
      }`}
    >
      {notice.text}{" "}
      {notice.sig && (
        <a className="font-medium underline underline-offset-2" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
          View transaction
        </a>
      )}
    </p>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <dt className="opacity-75">{k}</dt>
      <dd className="num font-medium">{v}</dd>
    </div>
  );
}

const sinceExpiry = (endTs: number, now: number) => {
  const s = Math.max(0, now - endTs);
  const p = (n: number) => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${p(Math.floor((s % 3600) / 60))}m` : `${p(Math.floor(s / 60))}:${p(s % 60)}`;
};

export function TradePanel({
  call,
  now,
  url,
  onChanged,
  preset,
}: {
  call: CallView;
  now: number;
  url: string;
  onChanged?: () => void;
  /** Prefill side and amount from outside (B1 "Back your own call"); a new `at` applies it again. */
  preset?: { side: Side; amount: number; at: number; submit?: boolean };
}) {
  const wallet = useActiveWallet();
  const { market, reload: reloadMarket } = useMarket(call.market);
  const { position, reload: reloadPosition } = usePosition(market);
  const [side, setSide] = useState<Side>("yes");
  const [amount, setAmount] = useState("5");
  const [custom, setCustom] = useState(false);
  useEffect(() => {
    if (!preset) return;
    setSide(preset.side);
    setAmount(String(preset.amount));
    setCustom(!PRESETS.includes(preset.amount));
  }, [preset]);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [shake, setShake] = useState(0);
  const [sellQuote, setSellQuote] = useState<SellQuote | null>(null);
  const [sellPct, setSellPct] = useState<SellPortion>(100);
  const [tx, setTx] = useState<TxState | null>(null);
  const [claimed, setClaimed] = useState<number | null>(null);
  const { share } = useShare(call, url);

  // Landing cards link here with ?side=no; the mobile trade bar picks a side too.
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("side");
    if (s === "yes" || s === "no") setSide(s);
    const pick = (e: Event) => {
      setSide((e as CustomEvent<Side>).detail);
      document.getElementById("trade")?.scrollIntoView({ behavior: "smooth", block: "center" });
    };
    window.addEventListener("crier:trade-side", pick);
    return () => window.removeEventListener("crier:trade-side", pick);
  }, []);

  const open = !!market && !market.resolved && now < market.endTs;
  const odds = market && open ? yesPrice(market, now) : call.yesPrice;
  const amountNum = Number(amount);
  const quote = useMemo(() => {
    if (!market || !open || !(amountNum > 0)) return null;
    try {
      return quoteBuy({ market, now, amountUsdc: amountNum, side });
    } catch {
      return null;
    }
  }, [market, open, amountNum, side, now]);

  useEffect(() => setSellQuote(null), [position, side]);

  /** Sign and send, moving the sheet from "sign" to "confirming". */
  const send = (ixs: TransactionInstruction[]) => {
    setTx({ stage: "signing" });
    return wallet.send(ixs, { onSigned: () => setTx({ stage: "pending" }) });
  };

  const afterTx = async (text: string, sig: string, sheet: Omit<TxState, "stage" | "sig">) => {
    setNotice({ kind: "ok", text, sig });
    setTx(null);
    toast.rich({ tone: "ok", title: sheet.title ?? text, body: sheet.detail, action: { label: "View transaction", href: explorerTx(sig), external: true } });
    await Promise.all([reloadMarket(), reloadPosition(position ?? { yesRaw: 0n, noRaw: 0n, usdcRaw: 0n }), wallet.refresh()]);
    onChanged?.();
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
      if (label === "buy") window.dispatchEvent(new CustomEvent("crier:buy-done", { detail: { ok: true } }));
    } catch (e) {
      if (label === "buy") window.dispatchEvent(new CustomEvent("crier:buy-done", { detail: { ok: false } }));
      setTx(null);
      const text = friendlyError(e);
      setNotice({ kind: "error", text });
      toast.rich({ tone: "error", title: "Transaction failed", body: text });
      setShake((s) => s + 1);
    } finally {
      setBusy(null);
    }
  };

  const freshOdds = async (marketKey: PublicKey) => {
    const info = await wallet.connection.getAccountInfo(marketKey).catch(() => null);
    return info ? yesPrice(decodeMarket(info.data), Math.floor(Date.now() / 1000)) : null;
  };

  const buy = () =>
    run("buy", async () => {
      if (!wallet.publicKey) throw new Error("Wallet is still loading.");
      const clients = getClients();
      const marketKey = new PublicKey(call.market);
      const attempt = async (m: MarketState) => {
        const q = quoteBuy({ market: m, now: Math.floor(Date.now() / 1000), amountUsdc: amountNum, side });
        const ixs = await buildBuyIxs(clients, { signer: wallet.publicKey!, market: marketKey, marketState: m, quote: q });
        return { q, sig: await send(ixs) };
      };
      let res;
      try {
        res = await attempt(market!);
      } catch (e) {
        if (!isSlippage(e)) throw e;
        // TC-W06: price moved; re-quote once against fresh state.
        const info = await wallet.connection.getAccountInfo(marketKey);
        if (!info) throw e;
        res = await attempt(decodeMarket(info.data));
      }
      const verb = side === "yes" ? "Backed" : "Faded";
      const before = side === "yes" ? res.q.priceBefore : 1 - res.q.priceBefore;
      const after = await freshOdds(marketKey);
      const shares = `${fmtTok(res.q.expectedOutRaw)} ${side.toUpperCase()} shares`;
      await afterTx(`${verb} with ${mUsdc(amountNum)}. You hold about ${fmtTok(res.q.expectedOutRaw)} ${side.toUpperCase()}.`, res.sig, {
        title: `${verb} ${mUsdc(amountNum)}`,
        detail: after !== null ? `${shares} · odds moved ${pct(before)} → ${pct(after)} YES.` : `${shares}.`,
      });
      if (call.phase === "live")
        toast.rich({ tone: "info", title: "Tell the room why?", body: "One line under Takes. Your side shows next to it.", action: { label: "Add a take", href: "#takes" } });
    });

  const prepareSell = (s: Side, percent: SellPortion = sellPct) =>
    run("quote-sell", async () => {
      setSellPct(percent);
      const raw = sellPortion(s === "yes" ? position!.yesRaw : position!.noRaw, percent);
      if (raw <= 0n) throw new Error("That share of your position is too small to sell. Pick a larger one.");
      const q = await quoteSellBySim(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(call.market),
        marketState: market!,
        side: s,
        amountRaw: raw,
      });
      setSellQuote(q);
    });

  const sell = () =>
    run("sell", async () => {
      const q = sellQuote!;
      const ix = await buildSellIx(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(call.market),
        marketState: market!,
        side: q.side,
        amountRaw: q.amountRaw,
        minOutRaw: q.minOutRaw,
      });
      const sig = await send([ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }), ix]);
      setSellQuote(null);
      await afterTx(`Sold ${fmtTok(q.amountRaw)} ${q.side.toUpperCase()} for about ${fmtTok(q.expectedOutRaw)} mUSDC.`, sig, {
        title: `Sold ${fmtTok(q.amountRaw)} ${q.side.toUpperCase()}`,
        detail: `About ${fmtTok(q.expectedOutRaw)} mUSDC back in your wallet.`,
      });
    });

  const resolve = () =>
    run("resolve", async () => {
      const ix = await buildResolveIx(getClients(), {
        call: { caller: new PublicKey(call.caller), pmMarket: new PublicKey(call.market), asset: call.asset, feedId: "" },
        resolver: wallet.publicKey!,
      });
      const sig = await send([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), ix]);
      await afterTx("Settled from the Pyth price account.", sig, { title: "Settled from Pyth", detail: "The market is resolved on-chain." });
    });

  const yes = position?.yesRaw ?? 0n;
  const no = position?.noRaw ?? 0n;
  const winning = call.outcome === "yes" ? yes : call.outcome === "no" ? no : 0n;

  const settle = () =>
    run("settle", async () => {
      const ixs = await buildSettleIxs(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(call.market),
        marketState: market!,
      });
      const paid = toUsdc(winning);
      const sig = await send(ixs);
      if (paid > 0) setClaimed(paid);
      await afterTx("Claimed. Your winnings are in your wallet.", sig, {
        title: paid > 0 ? `Claimed ${money(paid)}` : "Cleared",
        detail: paid > 0 ? `${mUsdc(paid)} sent to your wallet.` : "Your losing tokens are cleared.",
      });
    });


  const ready = wallet.status === "ready" && !!wallet.publicKey;
  // O1 "Back it": a preset with submit buys as soon as the quote is ready.
  const [autoAt, setAutoAt] = useState<number | null>(null);
  useEffect(() => {
    if (preset?.submit) setAutoAt(preset.at);
  }, [preset]);
  useEffect(() => {
    if (autoAt === null || !quote || !ready || busy) return;
    setAutoAt(null);
    void buy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAt, quote, ready, busy]);
  // A first trade opens two token accounts (~0.004 SOL); below this the fee cannot be paid.
  const lowSol = !!wallet.balances && wallet.balances.sol < 0.0025;
  const lowUsdc = !!wallet.balances && amountNum > wallet.balances.usdc;
  const lowFunds = lowSol || lowUsdc;
  const resolved = call.phase === "resolved" && !!market?.resolved;
  const held = yes > 0n || no > 0n;
  const stuck = call.phase === "voidable" || call.phase === "stale";
  const opposing = opposingHolding(side, position);

  const tone = open
    ? "bg-accent text-ink"
    : resolved
      ? claimed !== null || !held
        ? "bg-ink text-paper"
        : winning > 0n
          ? "bg-accent text-ink"
          : "bg-paper-deep text-ink"
      : stuck
        ? "bg-fade text-ink"
        : "bg-accent text-ink";
  const big = "press flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-4 text-[17px] font-semibold disabled:opacity-40";

  const positionRows = (
    <ul className="mt-3 space-y-3">
      {(
        [
          ["yes", yes],
          ["no", no],
        ] as [Side, bigint][]
      )
        .filter(([, raw]) => raw > 0n)
        .map(([s, raw]) => (
          <li key={s} className="flex items-center justify-between gap-3">
            <span>
              <strong className="num text-[17px]">
                {fmtTok(raw)} {s.toUpperCase()}
              </strong>{" "}
              <span className="text-[13px] opacity-70">pays {fmtTok(raw)} mUSDC if {s === "yes" ? "it hits" : "it misses"}</span>
            </span>
            {open && (
              <button
                type="button"
                data-testid={`sell-${s}`}
                disabled={!!busy}
                onClick={() => prepareSell(s, 100)}
                className="press shrink-0 rounded-full border border-ink/40 px-4 py-1.5 text-[14px] font-medium hover:bg-ink hover:text-paper disabled:opacity-40"
              >
                {busy === "quote-sell" ? "Pricing…" : "Sell"}
              </button>
            )}
          </li>
        ))}
    </ul>
  );

  return (
    <section id="trade" aria-label="Trade" className={`scroll-mt-32 rounded-[28px] p-5 transition-colors sm:p-7 ${tone}`}>
      {open && (
        <>
          {odds !== null && odds !== undefined && <OddsBar yes={odds} tone="orange" sides />}

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-ink/10 p-1.5" role="radiogroup" aria-label="Side">
            {(["yes", "no"] as Side[]).map((s) => {
              const active = side === s;
              const p = odds != null ? (s === "yes" ? odds : 1 - odds) : null;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={s === "yes" ? "side-back" : "side-fade"}
                  onClick={() => setSide(s)}
                  className={`press rounded-xl px-3 py-3.5 text-[16px] font-semibold ${
                    active ? "bg-ink text-paper shadow-[0_6px_18px_-8px_rgb(0_0_0/0.6)]" : "text-ink/70 hover:bg-ink/10"
                  }`}
                >
                  {s === "yes" ? "Back" : "Fade"}
                  {p !== null && <span className="num font-normal"> · {cents(p)}</span>}
                </button>
              );
            })}
          </div>

          <label className="mt-6 block text-[14px] font-medium opacity-80" htmlFor="amount">
            Amount (mUSDC)
          </label>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {PRESETS.map((v) => {
              const on = !custom && amountNum === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => {
                    setCustom(false);
                    setAmount(String(v));
                  }}
                  aria-pressed={on}
                  className={`press num rounded-xl py-3 text-[15px] ${on ? "border-2 border-ink font-bold" : "border border-ink/25 hover:border-ink/60"}`}
                >
                  ${v}
                </button>
              );
            })}
            <input
              id="amount"
              inputMode="decimal"
              placeholder="Custom"
              value={custom ? amount : ""}
              onFocus={() => setCustom(true)}
              onChange={(e) => {
                setCustom(true);
                setAmount(e.target.value.replace(/[^0-9.]/g, ""));
              }}
              className={`num w-full min-w-0 rounded-xl bg-transparent px-2 py-3 text-center text-[15px] placeholder:text-ink/60 focus:outline-none ${
                custom ? "border-2 border-ink font-bold" : "border border-ink/25"
              }`}
              aria-describedby="quote"
            />
          </div>

          <div id="quote" className="mt-5 min-h-[8.5rem] rounded-2xl bg-ink/10 px-4 py-3 text-[15px]" data-testid="quote">
            {quote ? (
              <dl>
                <Row k="You get" v={`${fmtTok(quote.expectedOutRaw)} ${side === "yes" ? "YES" : "NO"}`} />
                <Row k="Payout if right" v={money(quote.payoutIfWin)} />
                <Row k="Caller fee (1%)" v={money(amountNum * 0.01)} />
                <Row k="Max slippage" v="1%" />
              </dl>
            ) : (
              <p className="py-2 opacity-75">{amountNum > 0 ? "Reading the market…" : "Pick an amount."}</p>
            )}
          </div>

          {opposing && (
            <div className="drop-in mt-4 rounded-2xl border border-ink/30 px-4 py-3 text-[14px] leading-snug" data-testid="opposite-warning">
              You already hold <strong className="num">{fmtTok(opposing.raw)} {opposing.side.toUpperCase()}</strong>. Buying{" "}
              {side.toUpperCase()} too hedges your bet and pays the 2% swap fee twice. Changed your mind? Selling is usually cheaper.
              <button
                type="button"
                data-testid="opposite-sell"
                disabled={!!busy}
                onClick={() => {
                  prepareSell(opposing.side, 100);
                  document.querySelector('[data-testid="position"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className="press mt-2 block rounded-full border border-ink/40 px-4 py-1.5 font-medium hover:bg-ink hover:text-paper disabled:opacity-40"
              >
                {busy === "quote-sell" ? "Pricing…" : `Sell my ${opposing.side.toUpperCase()} instead`}
              </button>
            </div>
          )}

          <button
            type="button"
            data-testid="trade-submit"
            disabled={!ready || !quote || !!busy || !!lowFunds}
            onClick={buy}
            className={`${big} mt-5 bg-ink text-paper hover:bg-char`}
          >
            {busy === "buy"
              ? "Sending…"
              : (pendingButtonLabel(wallet.signer) ??
                (wallet.status === "error"
                  ? "Wallet unavailable"
                  : !ready
                    ? "Setting up your wallet…"
                    : lowSol
                      ? "Needs devnet SOL for the fee"
                      : lowUsdc
                        ? "Not enough mUSDC"
                        : `${side === "yes" ? "Back" : "Fade"} for ${money(amountNum > 0 ? amountNum : 0)}`))}
          </button>
          {ready && lowFunds && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-ink bg-paper px-4 py-3 text-ink" data-testid="low-funds">
              <Icon name="coins" className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1 text-[15px] font-medium">
                {lowUsdc && wallet.balances
                  ? `You need ${n2(amountNum - wallet.balances.usdc)} more mUSDC for this trade.`
                  : "You need a little devnet SOL for the network fee."}
              </span>
              <button
                type="button"
                data-testid="trade-topup"
                disabled={wallet.status === "funding"}
                onClick={() => void wallet.topUp()}
                className="press min-h-10 rounded-full border-2 border-ink px-4 text-[14px] font-semibold hover:bg-ink hover:text-paper disabled:opacity-40"
              >
                {wallet.status === "funding" ? "Sending…" : "Get test funds"}
              </button>
            </div>
          )}
          {wallet.error && (ready ? lowFunds : wallet.status === "error") && (
            <p className="mt-2 text-center text-[13px] text-rust" data-testid="wallet-error">
              {wallet.error}
            </p>
          )}
          <SignerNote className="mt-3" />
        </>
      )}

      {!open && call.phase === "resolvable" && (
        <div>
          <p className="kicker text-ink/70">Awaiting settlement</p>
          <p className="num mt-3 text-[44px] leading-none font-bold sm:text-[56px]">{sinceExpiry(call.endTs, now)}</p>
          <p className="text-[13px] opacity-70">since expiry</p>
          <p className="display mt-4 text-[34px]">Waiting for price</p>
          {call.exactOnly ? (
            <p className="mt-2 text-[15px] leading-snug opacity-85" data-testid="exact-settle">
              The keeper settles from the first Pyth {call.asset}/USD price at or after expiry. The program checks that the
              price before it came earlier than expiry, so exactly one price qualifies and nobody picks it. Usually within a
              minute.
            </p>
          ) : (
            <>
              <p className="mt-2 text-[15px] leading-snug opacity-85">
                The keeper settles from the first Pyth {call.asset}/USD price published within{" "}
                {call.asset ? FEEDS[call.asset].maxPublishDelay : 75} s after expiry. Anyone can do it.
              </p>
              <button type="button" data-testid="resolve" disabled={!ready || !!busy} onClick={resolve} className={`${big} mt-5 bg-ink text-paper hover:bg-char`}>
                {busy === "resolve" ? "Settling…" : (
                  <>
                    Resolve now <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </>
          )}
        </div>
      )}

      {stuck && !resolved && (
        <div>
          <p className="kicker text-ink/70">Stale</p>
          <p className="display mt-3 text-[34px]">No price in window</p>
          <p className="mt-2 text-[15px] leading-snug opacity-85">
            The sponsor feed published no price inside the window after expiry. Anyone can still settle this call from the
            first Pyth price after expiry, proven on-chain; nobody picks the result. It counts like any other call.
          </p>
        </div>
      )}

      {resolved && (
        <div>
          <p className={`kicker ${tone.includes("text-paper") ? "text-paper/60" : "text-ink/60"}`}>
            {held || claimed !== null ? "Your position" : "Settled"}
          </p>
          {claimed !== null ? (
            <>
              <p className="num mt-3 text-[44px] leading-none font-bold text-accent">+{money(claimed)}</p>
              <p className="text-[13px] opacity-70">sent to your wallet</p>
              <p className="display mt-4 text-[38px]">Paid out.</p>
              <button type="button" onClick={share} className={`${big} mt-5 bg-accent text-ink hover:bg-accent-deep`}>
                Share result card <ArrowRight className="h-5 w-5" />
              </button>
            </>
          ) : held ? (
            <>
              <p className="display mt-2 text-[38px]">{winning > 0n ? "You were right." : "Not this time."}</p>
              <div className="mt-4 rounded-2xl bg-ink/10 px-4 py-3" data-testid="position">
                {positionRows}
                {winning > 0n && (
                  <dl className="mt-3 border-t border-ink/15 pt-2 text-[15px]">
                    <Row k="Payout" v={mUsdc(toUsdc(winning))} />
                  </dl>
                )}
              </div>
              <button
                type="button"
                data-testid="claim"
                disabled={!ready || !!busy}
                onClick={settle}
                className={`${big} mt-5 ${winning > 0n ? "bg-ink text-paper hover:bg-char" : "border border-ink/40 hover:bg-ink/10"}`}
              >
                {busy === "settle" ? "Claiming…" : winning > 0n ? `Claim ${money(toUsdc(winning))}` : "Clear losing tokens"}
              </button>
            </>
          ) : (
            <>
              <p className="display mt-2 text-[38px]">
                {call.outcome === "yes" ? "The call hit." : "The call missed."}
              </p>
              <p className="mt-2 text-[15px] opacity-75">
                Settled {call.outcome.toUpperCase()}
                {call.resolvedPrice !== null && <> at {usd(call.resolvedPrice)} (Pyth)</>}
                {call.adminResolved && " by the admin after the price window was missed"}. You had no position on this call.
              </p>
            </>
          )}
        </div>
      )}

      {open && held && (
        <div className="mt-6 border-t border-ink/20 pt-5" data-testid="position">
          <p className="kicker text-ink/70">Your position</p>
          {positionRows}
          {sellQuote && (
            <div className="drop-in mt-4 rounded-2xl bg-ink/10 p-4 text-[14px]">
              <div className="mb-3 flex gap-2" role="radiogroup" aria-label="How much to sell">
                {SELL_PORTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={sellPct === p}
                    data-testid={`sell-pct-${p}`}
                    disabled={!!busy}
                    onClick={() => prepareSell(sellQuote.side, p)}
                    className={`press num rounded-full px-3.5 py-1 font-medium disabled:opacity-40 ${
                      sellPct === p ? "bg-ink text-paper" : "border border-ink/30 hover:bg-ink/10"
                    }`}
                  >
                    {p === 100 ? "All" : `${p}%`}
                  </button>
                ))}
              </div>
              Sell {fmtTok(sellQuote.amountRaw)} {sellQuote.side.toUpperCase()} for about{" "}
              <strong className="num">{fmtTok(sellQuote.expectedOutRaw)} mUSDC</strong>?
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  data-testid="sell-confirm"
                  disabled={!!busy}
                  onClick={sell}
                  className="press rounded-full bg-ink px-5 py-2 font-semibold text-paper disabled:opacity-40"
                >
                  {busy === "sell" ? "Selling…" : "Sell now"}
                </button>
                <button type="button" onClick={() => setSellQuote(null)} className="press rounded-full px-4 py-2 hover:bg-ink/10">
                  Keep it
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <NoticeLine notice={notice} shake={shake} />

      {(open || resolved) && (
        <ShareActions call={call} url={url} className={`mt-5 ${tone.includes("text-paper") ? "text-paper" : "text-ink"}`} />
      )}

      {tx && <TxSheet tx={tx} />}
    </section>
  );
}
