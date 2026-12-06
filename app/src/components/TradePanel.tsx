"use client";
import { useEffect, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import {
  buildBuyIxs,
  buildResolveIx,
  buildSellIx,
  buildSettleIxs,
  decodeMarket,
  quoteBuy,
  quoteSellBySim,
  toUsdc,
  type CallView,
  type MarketState,
  type SellQuote,
  type Side,
} from "@crier/core";
import { ComputeBudgetProgram } from "@solana/web3.js";
import { getClients } from "@/lib/clients";
import { explorerTx } from "@/lib/env";
import { friendlyError, isSlippage } from "@/lib/txError";
import { useActiveWallet } from "@/wallet/WalletContext";
import { openWalletMenu } from "@/wallet/WalletOptions";
import { useMarket, usePosition } from "./useMarket";
import { mUsdc, pct } from "./format";
import { SELL_PORTIONS, sellPortion, type SellPortion } from "@/lib/portion";

const PRESETS = [5, 10, 25];
const fmtTok = (raw: bigint | number) => toUsdc(raw).toLocaleString("en-US", { maximumFractionDigits: 2 });

type Notice = { kind: "ok" | "error"; text: string; sig?: string } | null;

function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p role="status" data-testid="trade-notice" className={`mt-3 text-sm ${notice.kind === "ok" ? "text-ok" : "text-fade-deep"}`}>
      {notice.text}{" "}
      {notice.sig && (
        <a className="underline underline-offset-2" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
          View transaction
        </a>
      )}
    </p>
  );
}

export function TradePanel({ call, now, onChanged }: { call: CallView; now: number; onChanged?: () => void }) {
  const wallet = useActiveWallet();
  const { market, reload: reloadMarket } = useMarket(call.market);
  const { position, reload: reloadPosition } = usePosition(market);
  const [side, setSide] = useState<Side>("yes");
  const [amount, setAmount] = useState("5");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [sellQuote, setSellQuote] = useState<SellQuote | null>(null);
  const [sellPct, setSellPct] = useState<SellPortion>(100);

  const open = !!market && !market.resolved && now < market.endTs;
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

  const afterTx = async (text: string, sig: string) => {
    setNotice({ kind: "ok", text, sig });
    await Promise.all([reloadMarket(), reloadPosition(position ?? { yesRaw: 0n, noRaw: 0n, usdcRaw: 0n }), wallet.refresh()]);
    onChanged?.();
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setNotice({ kind: "error", text: friendlyError(e) });
    } finally {
      setBusy(null);
    }
  };

  const buy = () =>
    run("buy", async () => {
      if (!wallet.publicKey) throw new Error("Wallet is still loading.");
      const clients = getClients();
      const marketKey = new PublicKey(call.market);
      const attempt = async (m: MarketState) => {
        const q = quoteBuy({ market: m, now: Math.floor(Date.now() / 1000), amountUsdc: amountNum, side });
        const ixs = await buildBuyIxs(clients, { signer: wallet.publicKey!, market: marketKey, marketState: m, quote: q });
        return { q, sig: await wallet.send(ixs) };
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
      await afterTx(`${verb} with ${mUsdc(amountNum)}. You hold about ${fmtTok(res.q.expectedOutRaw)} ${side.toUpperCase()}.`, res.sig);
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
      const sig = await wallet.send([ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }), ix]);
      setSellQuote(null);
      await afterTx(`Sold ${fmtTok(q.amountRaw)} ${q.side.toUpperCase()} for about ${fmtTok(q.expectedOutRaw)} mUSDC.`, sig);
    });

  const resolve = () =>
    run("resolve", async () => {
      const ix = await buildResolveIx(getClients(), {
        call: { caller: new PublicKey(call.caller), pmMarket: new PublicKey(call.market), asset: call.asset, feedId: "" },
        resolver: wallet.publicKey!,
      });
      const sig = await wallet.send([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }), ix]);
      await afterTx("Settled from the Pyth price account.", sig);
    });

  const settle = () =>
    run("settle", async () => {
      const ixs = await buildSettleIxs(getClients(), {
        signer: wallet.publicKey!,
        market: new PublicKey(call.market),
        marketState: market!,
      });
      const sig = await wallet.send(ixs);
      await afterTx("Claimed. Your winnings are in your wallet.", sig);
    });

  const yes = position?.yesRaw ?? 0n;
  const no = position?.noRaw ?? 0n;
  const winning = call.outcome === "yes" ? yes : call.outcome === "no" ? no : 0n;
  const ready = wallet.status === "ready" && !!wallet.publicKey;
  // A first trade opens two token accounts (~0.004 SOL); below this the fee cannot be paid.
  const lowSol = !!wallet.balances && wallet.balances.sol < 0.0025;
  const lowUsdc = !!wallet.balances && amountNum > wallet.balances.usdc;
  const lowFunds = lowSol || lowUsdc;

  return (
    <section aria-label="Trade" className="rounded-3xl bg-white p-5 shadow-[0_18px_40px_-24px_rgb(27_23_64/0.45)] sm:p-6">
      {open && (
        <>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Side">
            {(["yes", "no"] as Side[]).map((s) => {
              const active = side === s;
              const p = quote && s === side ? quote.priceBefore : null;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={s === "yes" ? "side-back" : "side-fade"}
                  onClick={() => setSide(s)}
                  className={`rounded-2xl px-4 py-3 text-left transition-colors ${
                    active
                      ? s === "yes"
                        ? "bg-back text-white"
                        : "bg-fade text-white"
                      : "bg-paper text-ink-soft hover:bg-paper-deep"
                  }`}
                >
                  <span className="block font-display text-3xl font-extrabold leading-none">{s === "yes" ? "Back" : "Fade"}</span>
                  <span className="mt-1 block text-sm opacity-90">
                    {s === "yes" ? "It happens" : "It doesn't"}
                    {p !== null && ` at ${pct(p)}`}
                  </span>
                </button>
              );
            })}
          </div>

          <label className="mt-5 block text-sm font-medium text-ink-soft" htmlFor="amount">
            Amount in mUSDC
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {PRESETS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setAmount(String(v))}
                aria-pressed={amountNum === v}
                className={`rounded-full px-4 py-2 text-sm font-semibold ${
                  amountNum === v ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-paper-deep"
                }`}
              >
                {v}
              </button>
            ))}
            <input
              id="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="w-28 rounded-full border border-rule bg-paper px-4 py-2 text-sm font-semibold focus:border-ink focus:outline-none"
              aria-describedby="quote"
            />
          </div>

          <p id="quote" className="mt-4 min-h-[3rem] text-sm text-ink-soft" data-testid="quote">
            {quote ? (
              <>
                You get about <strong className="text-ink">{fmtTok(quote.expectedOutRaw)} {side === "yes" ? "YES" : "NO"}</strong>, worth{" "}
                <strong className="text-ink">{mUsdc(quote.payoutIfWin)}</strong> if the call {side === "yes" ? "hits" : "misses"}.
                {" "}That is {quote.avgPrice.toFixed(2)} mUSDC per token, fee included.
              </>
            ) : amountNum > 0 ? (
              "Reading the market…"
            ) : (
              "Enter an amount."
            )}
          </p>

          <button
            type="button"
            data-testid="trade-submit"
            disabled={!ready || !quote || !!busy || !!lowFunds}
            onClick={buy}
            className={`mt-2 w-full rounded-2xl px-5 py-4 font-display text-2xl font-extrabold text-white disabled:opacity-40 ${
              side === "yes" ? "bg-back hover:bg-back-deep" : "bg-fade hover:bg-fade-deep"
            }`}
          >
            {busy === "buy"
              ? "Sending…"
              : !ready
                ? "Setting up your wallet…"
                : lowSol
                  ? "Needs devnet SOL for the fee"
                  : lowUsdc
                    ? "Not enough mUSDC"
                    : `${side === "yes" ? "Back" : "Fade"} with ${amountNum > 0 ? amountNum : 0} mUSDC`}
          </button>
          {ready && lowFunds && (
            <button
              type="button"
              data-testid="trade-topup"
              disabled={wallet.status === "funding"}
              onClick={() => void wallet.topUp()}
              className="mt-2 w-full rounded-2xl bg-paper px-5 py-3 text-sm font-semibold text-ink hover:bg-paper-deep disabled:opacity-50"
            >
              {wallet.status === "funding" ? "Sending test funds…" : "Get devnet test funds"}
            </button>
          )}
          {wallet.kind === "burner" && (
            <p className="mt-3 text-center text-sm text-muted" data-testid="wallet-hint">
              Trading with a test wallet in this browser.{" "}
              <button type="button" data-testid="use-own-wallet" onClick={openWalletMenu} className="font-semibold text-ink underline underline-offset-2">
                Use your own wallet
              </button>
            </p>
          )}
        </>
      )}

      {!open && call.phase === "resolvable" && (
        <div>
          <p className="text-ink-soft">Time is up. Anyone can settle this call from the Pyth price account now.</p>
          <button
            type="button"
            data-testid="resolve"
            disabled={!ready || !!busy}
            onClick={resolve}
            className="mt-3 w-full rounded-2xl bg-ink px-5 py-4 font-display text-2xl font-extrabold text-paper disabled:opacity-40"
          >
            {busy === "resolve" ? "Settling…" : "Settle from Pyth"}
          </button>
        </div>
      )}

      {(yes > 0n || no > 0n) && (
        <div className="mt-6 border-t border-rule pt-4" data-testid="position">
          <h3 className="text-sm font-semibold text-ink-soft">Your position</h3>
          <ul className="mt-2 space-y-2">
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
                    <strong className={s === "yes" ? "text-back" : "text-fade"}>
                      {fmtTok(raw)} {s.toUpperCase()}
                    </strong>{" "}
                    <span className="text-sm text-muted">pays {fmtTok(raw)} mUSDC if {s === "yes" ? "it hits" : "it misses"}</span>
                  </span>
                  {open && (
                    <button
                      type="button"
                      data-testid={`sell-${s}`}
                      disabled={!!busy}
                      onClick={() => prepareSell(s, 100)}
                      className="shrink-0 rounded-full bg-paper px-4 py-1.5 text-sm font-semibold hover:bg-paper-deep disabled:opacity-40"
                    >
                      {busy === "quote-sell" ? "Pricing…" : "Sell"}
                    </button>
                  )}
                </li>
              ))}
          </ul>
          {sellQuote && (
            <div className="mt-3 rounded-2xl bg-paper p-3 text-sm">
              <div className="mb-2 flex gap-2" role="radiogroup" aria-label="How much to sell">
                {SELL_PORTIONS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={sellPct === p}
                    data-testid={`sell-pct-${p}`}
                    disabled={!!busy}
                    onClick={() => prepareSell(sellQuote.side, p)}
                    className={`rounded-full px-3 py-1 font-semibold disabled:opacity-40 ${
                      sellPct === p ? "bg-ink text-paper" : "bg-white text-ink hover:bg-paper-deep"
                    }`}
                  >
                    {p === 100 ? "All" : `${p}%`}
                  </button>
                ))}
              </div>
              Sell {fmtTok(sellQuote.amountRaw)} {sellQuote.side.toUpperCase()} for about{" "}
              <strong>{fmtTok(sellQuote.expectedOutRaw)} mUSDC</strong>?
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  data-testid="sell-confirm"
                  disabled={!!busy}
                  onClick={sell}
                  className="rounded-full bg-ink px-4 py-1.5 font-semibold text-paper disabled:opacity-40"
                >
                  {busy === "sell" ? "Selling…" : "Sell now"}
                </button>
                <button type="button" onClick={() => setSellQuote(null)} className="rounded-full px-4 py-1.5 hover:bg-paper-deep">
                  Keep it
                </button>
              </div>
            </div>
          )}
          {market?.resolved && call.phase === "resolved" && (
            <button
              type="button"
              data-testid="claim"
              disabled={!ready || !!busy}
              onClick={settle}
              className="mt-4 w-full rounded-2xl bg-ok px-5 py-3 font-display text-2xl font-extrabold text-white disabled:opacity-40"
            >
              {busy === "settle" ? "Claiming…" : winning > 0n ? `Claim ${fmtTok(winning)} mUSDC` : "Clear losing tokens"}
            </button>
          )}
        </div>
      )}

      <NoticeLine notice={notice} />
    </section>
  );
}
