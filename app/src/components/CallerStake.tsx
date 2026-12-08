"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { fetchBalances, type CallView } from "@crier/core";
import { getClients } from "@/lib/clients";
import { sideFromBalance } from "@/lib/takes";
import { Icon } from "./ui";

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
  const pill = "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] uppercase";
  if (stake.side === "none")
    return (
      <span className={`${pill} border border-ink/25 font-normal text-muted`} data-testid="caller-stake">
        Caller holds no position
      </span>
    );
  const back = stake.side === "back";
  return (
    <span className={`${pill} border-2 ${back ? "border-ink" : "border-ink bg-fade"}`} data-testid="caller-stake" title="Read live from the caller's token accounts on Solana.">
      <Icon name={back ? "arrowUp" : "arrowDown"} className="h-3.5 w-3.5" strokeWidth={2.4} />
      Caller holds {stake.holding}
      {!back && " (faded own call)"}
    </span>
  );
}

/** Page 02 v2: the ink "Back your own call" pill, shown to the caller on their open call while they hold nothing. */
export function BackYourCall({ onBack }: { onBack: () => void }) {
  return (
    <div data-testid="back-your-call" title="Followers trust callers who hold their side. The badge shows what you hold, read from chain.">
      <button
        type="button"
        onClick={onBack}
        className="press flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink text-[16px] font-semibold text-paper hover:bg-char"
      >
        <Icon name="arrowUp" className="h-5 w-5 text-accent" /> Back your own call
      </button>
    </div>
  );
}
