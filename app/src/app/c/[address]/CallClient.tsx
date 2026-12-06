"use client";
import Link from "next/link";
import type { CallView, CallerRecord } from "@crier/core";
import { OddsBar } from "@/components/OddsBar";
import { Outcome } from "@/components/CallRow";
import { PriceChart } from "@/components/PriceChart";
import { ShareBar } from "@/components/ShareBar";
import { TradePanel } from "@/components/TradePanel";
import { useLivePrice, useNow, usePhoenix, useSnapshot } from "@/components/hooks";
import { useMarket } from "@/components/useMarket";
import { yesPrice } from "@crier/core";
import { deadline, record, shortAddr, timeLeft, usd } from "@/components/format";
import { HOUSE_CALLER } from "@/lib/env";

function Distance({ call, price, phoenixMark }: { call: CallView; price: number; phoenixMark: number | null }) {
  const winning = call.direction === "above" ? price > call.target : price < call.target;
  const diff = ((price - call.target) / call.target) * 100;
  return (
    <div className="space-y-1">
      <p className="text-ink-soft">
        Pyth now <strong className="text-ink tabular-nums" data-testid="live-price">{usd(price)}</strong>,{" "}
        {Math.abs(diff).toFixed(2)}% {diff >= 0 ? "above" : "below"} the target. If it ended now, the call would{" "}
        <strong className={winning ? "text-back" : "text-fade"}>{winning ? "hit" : "miss"}</strong>.
      </p>
      {phoenixMark !== null && (
        <p className="text-sm text-muted" data-testid="phoenix-mark">
          {call.asset} perp on Phoenix (mainnet): mark <span className="tabular-nums text-ink-soft">{usd(phoenixMark)}</span>. The
          call settles on Pyth only.
        </p>
      )}
    </div>
  );
}

export function CallClient({ initial, url }: { initial: CallView; url: string }) {
  const { data, reload } = useSnapshot(20_000);
  const now = useNow();
  const call = data?.calls.find((c) => c.address === initial.address) ?? initial;
  const caller: CallerRecord | undefined = data?.callers[call.caller];
  const { live, history } = useLivePrice(call.asset);
  const phoenix = usePhoenix(call.phase === "resolved" ? null : call.asset);
  const { market } = useMarket(call.market);
  const odds = market && !market.resolved && now < market.endTs ? yesPrice(market, now) : call.yesPrice;
  const phase = call.phase === "live" && now >= call.endTs ? "resolvable" : call.phase;
  const shown = { ...call, phase };

  return (
    <article className="pt-4">
      <p className="text-sm text-ink-soft">
        Called by{" "}
        <Link href={`/u/${call.caller}`} className="font-semibold text-ink underline-offset-4 hover:underline">
          {call.caller === HOUSE_CALLER ? "Crier house" : shortAddr(call.caller)}
        </Link>
        {caller && (
          <span className="text-muted">
            {" "}
            with a record of {record(caller.callsWon, caller.callsLost)}
          </span>
        )}{" "}
        when {call.asset} was {usd(call.createdPrice)}
      </p>
      <h1 className="mt-2 font-display text-6xl font-black leading-[0.88] tracking-tight sm:text-8xl" data-testid="call-headline">
        {call.headline}
      </h1>
      <p className="mt-3 text-lg">
        at <strong suppressHydrationWarning>{deadline(call.endTs)}</strong>
        <span className="ml-2 inline-flex items-center gap-2 text-ink-soft" data-testid="time-left" suppressHydrationWarning>
          {phase === "live" && <span className="live-dot" aria-hidden />}
          {phase === "live" ? timeLeft(call.endTs, now) : null}
        </span>
      </p>

      <div className="mt-6 space-y-3">
        {live && phase !== "resolved" && <Distance call={call} price={live.price} phoenixMark={phoenix?.markPrice ?? null} />}
        {odds !== null && odds !== undefined ? <OddsBar yes={odds} /> : <Outcome call={shown} />}
      </div>

      {call.asset && (
        <div className="mt-6">
          <PriceChart asset={call.asset} target={call.target} history={history} />
        </div>
      )}

      <div className="mt-8">
        <TradePanel call={shown} now={now} onChanged={reload} />
      </div>

      <div className="mt-8">
        <ShareBar call={call} url={url} />
      </div>

      <details className="mt-8 text-sm text-ink-soft">
        <summary className="cursor-pointer font-semibold text-ink">How this call settles</summary>
        <p className="mt-2 max-w-prose leading-relaxed">
          After {deadline(call.endTs)}, anyone can settle it. The Crier program reads the Pyth {call.asset}/USD price account on
          Solana, takes the first price published in the window after the deadline, and resolves the pm-AMM market. If the price
          is {call.direction} {usd(call.target)}, Back pays 1 mUSDC per YES token; otherwise Fade pays 1 mUSDC per NO token. The
          caller earns 1% of trading volume, minus 20% to the Crier treasury.
        </p>
      </details>
    </article>
  );
}
