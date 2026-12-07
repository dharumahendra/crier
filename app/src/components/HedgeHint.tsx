"use client";
import { FEEDS, hedgeFor, type CallView } from "@crier/core";
import { useActiveWallet } from "@/wallet/WalletContext";
import { useHolding } from "./CallerStake";
import { useLivePrice, useNow } from "./hooks";

/**
 * D4: the perp size that offsets this visitor's position right now (Crier is on
 * devnet, Phoenix on mainnet: no atomic hedge, only a suggested size).
 */
export function HedgeHint({ call }: { call: CallView }) {
  const wallet = useActiveWallet();
  const { bal } = useHolding(wallet.publicKey?.toBase58() ?? null, call.market, 30_000);
  const { live } = useLivePrice(call.asset ?? "SOL");
  const now = useNow(5_000);
  if (!call.asset || !bal || !live || call.phase !== "live") return null;
  const h = hedgeFor({
    spot: live.price,
    target: call.target,
    endTs: call.endTs,
    now,
    sigmaBps: FEEDS[call.asset].sigmaBps,
    direction: call.direction,
    yes: Number(bal.yesRaw) / 1e6,
    no: Number(bal.noRaw) / 1e6,
  });
  if (!h || h.notionalUsd < 0.01) return null;
  const side = h.perpSize < 0 ? "Short" : "Long";
  const size = Math.abs(h.perpSize);
  return (
    <div className="mb-3 rounded-xl bg-paper/70 p-3" data-testid="hedge-hint">
      <p className="font-semibold">
        Hedge your position: {side} {size.toLocaleString("en-US", { maximumSignificantDigits: 3 })} {call.asset} (≈ $
        {h.notionalUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })})
      </p>
      <p className="mt-1 text-[13px] text-ink-soft">
        Offsets how your {call.asset} {call.direction === "above" ? "above" : "below"} position moves with the price right now
        ({h.deltaUsdcPerUsd >= 0 ? "+" : "−"}
        {Math.abs(h.deltaUsdcPerUsd).toFixed(2)} mUSDC per $1). It changes as the price and clock move; near expiry it swings hard. A
        model estimate, not advice.
      </p>
    </div>
  );
}
