"use client";
import { useState } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { buildStakeIxs, stakeOutcome, stakeWindowLeft, stakeWindowSecs, toUsdc, type CallView, type StakeAccount } from "@crier/core";
import { getClients } from "@/lib/clients";
import { friendlyError } from "@/lib/txError";
import { explorerTx } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";
import { ChipAmount } from "./kit";
import { Icon, type IconName } from "./ui";
import { etDeadline } from "./format";
import { toast } from "./Toast";

export const STAKE_MAX = 1_000;
const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/* ---------------- WindowRing ---------------- */

/** Time left in the 10-minute window: accent above 2:00, deeper and pulsing under, grey when closed. */
export function WindowRing({ left, total, size = 128, dark = false }: { left: number; total: number; size?: number; dark?: boolean }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const closed = left <= 0;
  const urgent = !closed && left <= 120;
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} role="timer" aria-label={closed ? "Window closed" : `${mmss(left)} left`}>
      <svg viewBox="0 0 100 100" className={`absolute inset-0 -rotate-90 ${urgent ? "ring-urgent" : ""}`} aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke={dark ? "rgb(255 255 255 / 0.15)" : "var(--color-rule)"} strokeWidth="8" />
        {!closed && (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={urgent ? "var(--color-accent-deep)" : "var(--color-accent)"}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - frac)}
            style={{ transition: "stroke-dashoffset 1s linear" }}
          />
        )}
      </svg>
      <span className="relative text-center leading-none">
        <span className={`display block ${size >= 110 ? "text-[30px]" : "text-[20px]"} ${closed ? "text-muted" : ""}`} suppressHydrationWarning>
          {mmss(Math.max(0, left))}
        </span>
        <span className="mt-1 block font-mono text-[10px] tracking-[0.14em] text-muted uppercase">{closed ? "Closed" : "Left"}</span>
      </span>
    </div>
  );
}

/* ---------------- Stake (caller only, first 10 minutes) ---------------- */

export function useStakeAction(call: CallView, onDone: () => void) {
  const wallet = useActiveWallet();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);
  const stake = async (value: number) => {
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
      toast.rich({ tone: "ok", title: `Staked ${n2(value)} mUSDC`, body: "Locked until settle. Followers see it as a badge.", action: { label: "View transaction", href: explorerTx(sig), external: true } });
      onDone();
      void wallet.refresh();
    } catch (e) {
      const text = friendlyError(e);
      setNotice({ ok: false, text });
    } finally {
      setBusy(false);
    }
  };
  return { stake, busy, notice };
}

function StakeNotice({ notice }: { notice: { ok: boolean; text: string; sig?: string } | null }) {
  if (!notice) return null;
  return (
    <p role="status" data-testid="stake-notice" className={`mt-3 rounded-xl px-3 py-2 text-[14px] ${notice.ok ? "bg-ink/5" : "bg-rust-soft text-rust"}`}>
      {notice.text}{" "}
      {notice.sig && (
        <a className="underline" href={explorerTx(notice.sig)} target="_blank" rel="noreferrer">
          View transaction
        </a>
      )}
    </p>
  );
}

/**
 * C5 stake box: only the caller, only in the first 10 minutes. Once staked it
 * becomes the dark "add more" popover until the window closes.
 */
export function StakeBox({
  call,
  now,
  stake,
  onDone,
  onSkip,
}: {
  call: CallView;
  now: number;
  stake: StakeAccount | null | undefined;
  onDone: () => void;
  onSkip?: () => void;
}) {
  const wallet = useActiveWallet();
  const [amount, setAmount] = useState<number | null>(10);
  const { stake: send, busy, notice } = useStakeAction(call, onDone);
  const total = stakeWindowSecs(call.createdTs, call.endTs);
  const left = stakeWindowLeft(call.createdTs, now, call.endTs);
  if (call.phase !== "live" || left <= 0) return null;
  const staked = stake ? toUsdc(stake.amount) : 0;
  const balance = wallet.balances?.usdc ?? null;

  if (stake)
    return (
      <div className="rounded-2xl bg-ink p-6 text-paper shadow-[0_18px_40px_-18px_rgb(0_0_0/0.5)]" data-testid="stake-your-call">
        <div className="flex items-start justify-between gap-4">
          <p className="text-[20px] font-semibold">Staked {n2(staked)} mUSDC</p>
          <WindowRing left={left} total={total} size={64} dark />
        </div>
        <p className="mt-2 text-[15px] leading-snug text-paper/75" suppressHydrationWarning>
          Add to your stake: locked until settle ({etDeadline(call.endTs)}). You can still add until the window closes.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[5, 10, 25].map((v) => (
            <button
              key={v}
              type="button"
              disabled={busy || !wallet.publicKey || staked + v > STAKE_MAX}
              onClick={() => void send(v)}
              className="press h-12 rounded-xl border border-white/30 text-[17px] font-semibold hover:bg-white/10 disabled:opacity-40"
            >
              +{v}
            </button>
          ))}
        </div>
        <StakeNotice notice={notice} />
      </div>
    );

  const over = amount !== null && amount > STAKE_MAX;
  const short = amount !== null && balance !== null && amount > balance;
  return (
    <div className="rounded-[20px] border-2 border-ink bg-paper p-6 shadow-[8px_8px_0_0_var(--color-ink)] sm:p-7" data-testid="stake-your-call">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">Only you · only now</p>
          <p className="display mt-2 text-[30px] sm:text-[34px]">Put money on your word</p>
        </div>
        <WindowRing left={left} total={total} size={112} />
      </div>
      <p className="mt-4 text-[16px] leading-relaxed text-ink-soft">
        Stake on your own call. Right → it comes back. Wrong → it goes to the Crier treasury. Followers see it as a badge.
      </p>
      <ChipAmount className="mt-5" options={[5, 10, 25]} value={amount} onChange={setAmount} max={STAKE_MAX} disabled={busy} customLabel="Stake (mUSDC)" />
      <dl className="mt-5 divide-y divide-rule border-y border-rule text-[16px]">
        {(
          [
            ["Stake", `${amount ? n2(amount) : "–"} mUSDC`],
            ["Balance after", balance !== null && amount ? `${n2(balance - amount)} mUSDC` : "–"],
            ["Limit", `max ${STAKE_MAX.toLocaleString("en-US")} · window ${Math.round(total / 60)} min`],
          ] as [string, string][]
        ).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2">
            <dt className="text-ink-soft">{k}</dt>
            <dd className="num">{v}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        data-testid="stake-submit"
        disabled={!amount || over || short || busy || !wallet.publicKey}
        onClick={() => amount && void send(amount)}
        className="press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent text-[18px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-40"
      >
        <Icon name="lock" className="h-5 w-5" />
        {busy ? "Staking…" : short ? "Not enough mUSDC" : `Stake ${amount ? n2(amount) : ""} mUSDC`}
      </button>
      <p className="mt-3 font-mono text-[12px] text-muted" suppressHydrationWarning>
        Window closes in {mmss(left)}
      </p>
      {onSkip && (
        <button type="button" onClick={onSkip} className="mt-3 text-[15px] text-ink-soft hover:text-ink">
          Skip — publish without stake
        </button>
      )}
      <StakeNotice notice={notice} />
    </div>
  );
}

/* ---------------- Conviction (everyone) ---------------- */

type ConvState = "available" | "locked" | "returned" | "forfeited" | "refunded";
const STATES: Record<ConvState, { label: string; icon: IconName; tone: string; dark: boolean }> = {
  available: { label: "Available", icon: "hourglass", tone: "text-muted", dark: false },
  locked: { label: "Locked", icon: "lock", tone: "text-accent", dark: true },
  returned: { label: "Returned", icon: "checkCircle", tone: "text-ok", dark: true },
  forfeited: { label: "Forfeited", icon: "xCircle", tone: "text-rust", dark: true },
  refunded: { label: "Refund", icon: "refund", tone: "text-muted", dark: false },
};

export function convictionState(call: CallView, stake: StakeAccount | null | undefined, now: number): ConvState | null {
  if (!stake) return call.phase === "live" && stakeWindowLeft(call.createdTs, now, call.endTs) > 0 ? "available" : null;
  const status = call.phase === "resolved" ? "resolved" : call.phase === "stale" ? "stale" : "open";
  return stakeOutcome({ status, outcome: call.outcome, adminResolved: call.adminResolved }) as ConvState;
}

/** The "STAKED 50 mUSDC ON IT" pill in the call header. */
export function StakeBadge({ call, stake, now }: { call: CallView; stake: StakeAccount | null | undefined; now: number }) {
  const s = convictionState(call, stake, now);
  if (!stake || !s) return null;
  const amount = n2(toUsdc(stake.amount));
  const text =
    s === "locked" ? `Staked ${amount} mUSDC on it` : s === "returned" ? `Stake ${amount} returned` : s === "forfeited" ? `Stake ${amount} forfeited` : `Stake ${amount} refunded`;
  return (
    <span
      data-testid="call-stake"
      title="mUSDC the caller locked in the Crier program. A missed call sends it to the treasury."
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[12px] font-bold tracking-[0.08em] uppercase ${
        s === "locked" ? "bg-accent text-ink" : "border-2 border-ink"
      }`}
    >
      <Icon name="lock" className="h-3.5 w-3.5" strokeWidth={2.2} /> {text}
    </span>
  );
}

const STEP_ROWS: { k: ConvState | "settle"; label: string }[] = [
  { k: "available", label: "Available" },
  { k: "locked", label: "Locked" },
  { k: "settle", label: "Returned / Forfeited" },
];

/**
 * Caller's conviction card (page 02): what the caller locked, where it is in
 * its life, and a way to copy the caller. Without a stake it says what the
 * caller holds instead, read from chain.
 */
export function ConvictionCard({
  call,
  stake,
  now,
  name,
  holding,
  copyHref,
}: {
  call: CallView;
  stake: StakeAccount | null | undefined;
  now: number;
  name: string;
  /** "25 YES" when the caller holds a side in the market. */
  holding: string | null;
  copyHref: string | null;
}) {
  const s = convictionState(call, stake, now);
  const left = stakeWindowLeft(call.createdTs, now, call.endTs);
  const amount = stake ? n2(toUsdc(stake.amount)) : null;
  const title =
    s === "locked"
      ? `${name} put ${amount} mUSDC on their own word.`
      : s === "returned"
        ? `${amount} mUSDC back to ${name}.`
        : s === "forfeited"
          ? `${amount} mUSDC lost.`
          : s === "refunded"
            ? `${amount} mUSDC refunded.`
            : holding
              ? `${name} holds ${holding} on their own call.`
              : s === "available"
                ? "No stake yet."
                : null;
  if (!title) return null;
  const sub =
    s === "locked"
      ? "Locked until settle. Right → stake comes back. Wrong → it goes to the Crier treasury."
      : s === "returned"
        ? "Call was right. Stake returned."
        : s === "forfeited"
          ? "Call was wrong. Sent to the Crier treasury."
          : s === "refunded"
            ? "Market voided (no Pyth price). Stake refunded."
            : s === "available"
              ? `The caller can still stake: window open · ${mmss(left)} left.`
              : "Read live from the caller's token accounts on Solana.";
  const meta = s ? STATES[s] : null;
  const active = s === "available" ? 0 : s === "locked" ? 1 : s ? 2 : -1;
  return (
    <section aria-label="Caller's conviction" className="grid gap-6 rounded-[24px] bg-ink p-6 text-paper sm:p-7 md:grid-cols-[1fr_220px] md:items-center" data-testid="conviction">
      <div>
        <p className="flex items-center gap-2 font-mono text-[12px] font-bold tracking-[0.14em] text-accent uppercase">
          <Icon name="lock" className="h-4 w-4" /> Caller&apos;s conviction
          {meta && <span className="md:hidden">· {meta.label}</span>}
        </p>
        <p className="display mt-3 text-[28px] sm:text-[34px]" suppressHydrationWarning>
          {title}
        </p>
        <p className="mt-2 text-[15px] text-paper/70" suppressHydrationWarning>
          {sub}
        </p>
      </div>
      <div className="space-y-4">
        {s && (
          <ol className="hidden divide-y divide-white/12 text-[14px] md:block">
            {STEP_ROWS.map((r, i) => (
              <li key={r.k} className={`flex items-center gap-2.5 py-2 ${i === active ? "text-paper" : "text-paper/55"}`}>
                <span className={`h-2.5 w-2.5 rounded-full ${i === active ? "bg-accent" : "border border-paper/40"}`} aria-hidden />
                <span className={i === active ? "font-semibold" : ""}>{r.label}</span>
                <span className="ml-auto font-mono text-[11px] tracking-[0.1em]">{i === active ? "now" : i < active ? "done" : i === 2 ? "at settle" : "–"}</span>
              </li>
            ))}
          </ol>
        )}
        {copyHref && (
          <Link href={copyHref} className="press flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-paper text-[16px] font-semibold hover:bg-paper hover:text-ink">
            <Icon name="copy" className="h-4 w-4" /> Copy this caller
          </Link>
        )}
      </div>
    </section>
  );
}
