"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { fetchBalances, type CallView } from "@crier/core";
import { getClients } from "@/lib/clients";
import { sideFromBalance } from "@/lib/takes";

/** YES/NO raw balances of `owner` in one market, read live from its token accounts. */
export function useHolding(owner: string | null, market: string, everyMs = 30_000) {
  const [bal, setBal] = useState<{ yesRaw: bigint; noRaw: bigint } | null>(null);
  const load = useCallback(async () => {
    if (!owner) return;
    try {
      const b = await fetchBalances(getClients().connection, getClients(), new PublicKey(owner), [market]);
      setBal(b.get(market)!);
    } catch {
      /* keep the last value */
    }
  }, [owner, market]);
  useEffect(() => {
    setBal(null);
    void load();
    const t = setInterval(load, everyMs);
    return () => clearInterval(t);
  }, [load, everyMs]);
  return { bal, reload: load };
}

/** B1 stage 1: the caller's own YES/NO in this market. */
export function useCallerStake(call: Pick<CallView, "caller" | "market">, everyMs = 30_000) {
  const { bal, reload } = useHolding(call.caller, call.market, everyMs);
  return { stake: bal ? sideFromBalance(bal.yesRaw, bal.noRaw) : null, reload };
}

/** "Caller holds 25 YES": skin in the game, honest because it is read on-chain. */
export function CallerStakeBadge({ stake }: { stake: ReturnType<typeof sideFromBalance> | null }) {
  if (!stake) return null;
  if (stake.side === "none")
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 px-3 py-1 font-mono text-[12px] text-muted" data-testid="caller-stake">
        Caller holds no position
      </span>
    );
  const back = stake.side === "back";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[12px] font-bold ${back ? "bg-ink text-paper" : "bg-fade text-ink"}`}
      data-testid="caller-stake"
      title="Read live from the caller's token accounts on Solana."
    >
      <span aria-hidden className={`h-2 w-2 rounded-full ${back ? "bg-accent" : "bg-ink"}`} />
      Caller holds {stake.holding}
      {!back && " (faded own call)"}
    </span>
  );
}

/** Shown to the caller on their own open call while they hold nothing. */
export function BackYourCall({ onBack }: { onBack: () => void }) {
  return (
    <div className="rounded-[24px] border-2 border-accent bg-paper p-5" data-testid="back-your-call">
      <p className="display text-[26px]">Back your own call</p>
      <p className="mt-2 text-[15px] text-ink-soft">
        Followers trust callers who hold their side. A badge on this page shows what you hold, read from chain, so selling shows too.
      </p>
      <button type="button" onClick={onBack} className="press mt-4 rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-paper hover:bg-accent hover:text-ink">
        Back it with 10 mUSDC
      </button>
    </div>
  );
}
