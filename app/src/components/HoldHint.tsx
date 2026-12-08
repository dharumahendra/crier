"use client";
import { useMemo } from "react";
import { quoteBuy, type CallView, type Side } from "@crier/core";
import { useMarket, usePosition } from "./useMarket";
import { Icon } from "./ui";

const n0 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 2 });

/**
 * Page 02 v2 dashed hint under the trade panel: what you hold, and the buy on
 * the other side that pays the same either way (found by searching quoteBuy).
 * Clicking it fills that trade in the panel.
 */
export function HoldHint({ call, now, onPick }: { call: CallView; now: number; onPick: (side: Side, amount: number) => void }) {
  const { market } = useMarket(call.market);
  const { position } = usePosition(market);
  const hint = useMemo(() => {
    if (!market || market.resolved || now >= market.endTs || !position) return null;
    const yes = Number(position.yesRaw) / 1e6;
    const no = Number(position.noRaw) / 1e6;
    if (yes <= 0 && no <= 0) return null;
    const held: Side = yes >= no ? "yes" : "no";
    const big = Math.max(yes, no);
    const need = big - Math.min(yes, no);
    const other: Side = held === "yes" ? "no" : "yes";
    const out = (x: number) => {
      try {
        return Number(quoteBuy({ market, now, amountUsdc: x, side: other }).expectedOutRaw) / 1e6;
      } catch {
        return 0;
      }
    };
    let lo = 0;
    let hi = need;
    if (out(hi) < need) return { held, big, cost: null };
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (out(mid) >= need) hi = mid;
      else lo = mid;
    }
    return { held, big, cost: Math.ceil(hi * 100) / 100 };
  }, [market, position, now]);
  if (!hint) return null;
  const heldLabel = hint.held === "yes" ? "↑ Back" : "↓ Fade";
  const otherLabel = hint.held === "yes" ? "↓ Fade" : "↑ Back";
  const body = (
    <>
      <Icon name="arrowUp" className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
      <span>
        <span className="block font-semibold">
          You hold {heldLabel} {n0(hint.big)} {hint.held.toUpperCase()}.
        </span>
        {hint.cost !== null && hint.cost >= 0.01 && hint.cost <= 1_000 && (
          <span className="block text-[14px] text-ink-soft">
            {otherLabel} {n0(hint.cost)} locks in {n0(hint.big)} mUSDC either way. Not advice.
          </span>
        )}
      </span>
    </>
  );
  const cls = "flex w-full gap-3 rounded-2xl border-2 border-dashed border-ink/60 px-4 py-3 text-left text-[15px]";
  return hint.cost !== null && hint.cost >= 0.01 && hint.cost <= 1_000 ? (
    <button type="button" data-testid="hold-hint" className={`${cls} hover:bg-paper-deep`} onClick={() => onPick(hint.held === "yes" ? "no" : "yes", hint.cost!)}>
      {body}
    </button>
  ) : (
    <div data-testid="hold-hint" className={cls}>
      {body}
    </div>
  );
}
