"use client";
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { buildStakeIxs, fetchStake, stakeOutcome, stakeWindowLeft, stakeWindowSecs, toUsdc, type CallView, type StakeAccount } from "@crier/core";
import { getClients } from "@/lib/clients";
import { friendlyError } from "@/lib/txError";
import { explorerTx } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";

const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** B1 stage 2: the caller's locked stake on this call, read from its program account. */
export function useStake(call: string, everyMs = 30_000) {
  const [stake, setStake] = useState<StakeAccount | null | undefined>(undefined);
  const load = useCallback(async () => {
    try {
      setStake(await fetchStake(getClients().connection, new PublicKey(call)));
    } catch {
      /* keep the last value */
    }
  }, [call]);
  useEffect(() => {
    if (everyMs <= 0) return; // feature off: no RPC reads
    void load();
    const t = setInterval(load, everyMs);
    return () => clearInterval(t);
  }, [load, everyMs]);
  return { stake, reload: load };
}

const OUTCOME_TEXT = {
  locked: "locked until settlement",
  returned: "call hit: returned to the caller",
  forfeited: "call missed: goes to the treasury",
  refunded: "no price verdict: refunded",
} as const;

/** "Caller staked 20 mUSDC": money the caller loses if the call misses. */
export function StakeBadge({ call, stake }: { call: Pick<CallView, "phase" | "outcome" | "adminResolved">; stake: StakeAccount | null | undefined }) {
  if (!stake) return null;
  const status = call.phase === "resolved" ? "resolved" : call.phase === "stale" ? "stale" : "open";
  const o = stakeOutcome({ status, outcome: call.outcome, adminResolved: call.adminResolved });
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3 py-1 font-mono text-[12px] font-bold"
      data-testid="call-stake"
      title="mUSDC the caller locked in the Crier program. A missed call sends it to the treasury."
    >
      <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />
      Staked {n2(toUsdc(stake.amount))} mUSDC · {OUTCOME_TEXT[o]}
    </span>
  );
}

/** Shown to the caller in the first 10 minutes of a live call. */
export function StakeYourCall({ call, now, stake, onDone }: { call: CallView; now: number; stake: StakeAccount | null | undefined; onDone: () => void }) {
  const wallet = useActiveWallet();
  const [amount, setAmount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const left = stakeWindowLeft(call.createdTs, now, call.endTs);
  if (left <= 0 || call.phase !== "live") return null;
  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0 && value <= 1_000;

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const ixs = await buildStakeIxs(getClients(), {
        caller: wallet.publicKey!,
        call: new PublicKey(call.address),
        amountRaw: BigInt(Math.round(value * 1e6)),
      });
      const sig = await wallet.send(ixs);
      setNotice({ ok: true, text: `Staked ${n2(value)} mUSDC on your call.`, sig });
      onDone();
      void wallet.refresh();
    } catch (e) {
      setNotice({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(false);
    }
  };

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <div className="rounded-[24px] border-2 border-ink bg-paper p-5" data-testid="stake-your-call">
      <p className="display text-[26px]">{stake ? "Add to your stake" : "Put money on your word"}</p>
      <p className="mt-2 text-[15px] text-ink-soft">
        Lock mUSDC on this call. Hit and it comes back to you; miss and it goes to the treasury. Everyone sees the stake on this page. No early exit.
      </p>
      <div className="mt-4 flex items-center gap-2">
        <label className="sr-only" htmlFor="stake-amount">
          Stake (mUSDC)
        </label>
        <input
          id="stake-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          className="num w-28 rounded-xl border border-ink/30 bg-paper px-3 py-2.5 text-[16px]"
        />
        <button
          type="button"
          data-testid="stake-submit"
          disabled={!valid || busy || !wallet.publicKey}
          onClick={submit}
          className="press rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-paper hover:bg-accent hover:text-ink disabled:opacity-40"
        >
          {busy ? "Staking…" : `Stake ${valid ? n2(value) : ""} mUSDC`}
        </button>
      </div>
      <p className="mt-3 font-mono text-[12px] text-muted" suppressHydrationWarning>
        Window closes in {mm}:{ss} ({Math.round(stakeWindowSecs(call.createdTs, call.endTs) / 60)} min after the call opens)
      </p>
      {notice && (
        <p role="status" data-testid="stake-notice" className={`mt-3 rounded-xl px-3 py-2 text-[14px] ${notice.ok ? "bg-ink/5" : "bg-rust/10 text-rust"}`}>
          {notice.text}{" "}
          {notice.sig && (
            <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          )}
        </p>
      )}
    </div>
  );
}
