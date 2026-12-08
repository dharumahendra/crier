"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { stakeWindowLeft, toUsdc, type CallView, type StakeAccount } from "@crier/core";
import { explorerTx, G2_ENABLED } from "@/lib/env";
import { useActiveWallet } from "@/wallet/WalletContext";
import { ChipAmount } from "./kit";
import { Icon, Star } from "./ui";
import { etDeadline } from "./format";
import { shareText } from "./ShareBar";
import { STAKE_MAX, useStakeAction } from "./Conviction";

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const n2 = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 2 });

type StepState = "done" | "active" | "todo";

function Step({ n, title, state, right, children }: { n: number; title: string; state: StepState; right?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="border-t border-rule py-4">
      <div className="flex items-center gap-3">
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-[12px] font-bold ${
            state === "done" ? "bg-ok text-paper" : state === "active" ? "bg-accent text-ink" : "border-2 border-ink text-ink"
          }`}
          aria-hidden
        >
          {state === "done" ? <Icon name="check" className="h-4 w-4" strokeWidth={2.4} /> : n}
        </span>
        <span className={`text-[18px] font-semibold ${state === "todo" ? "text-ink-soft" : ""}`}>
          {title}
          <span className="sr-only"> ({state === "done" ? "done" : state === "active" ? "now" : "next"})</span>
        </span>
        {right && <span className="ml-auto">{right}</span>}
      </div>
      {state === "active" && children && <div className="mt-3">{children}</div>}
    </li>
  );
}

/**
 * O1: after /new publishes, the call page opens with this sheet (desktop:
 * centered popup, phone: bottom sheet; z:90). Steps: live → back it → stake → share.
 */
export function PostPublishSheet({
  call,
  url,
  sig,
  now,
  backed,
  stake,
  onBack,
  onStaked,
  onClose,
}: {
  call: CallView;
  url: string;
  sig: string | null;
  now: number;
  /** The caller holds YES in this market (read from chain). */
  backed: boolean;
  stake: StakeAccount | null | undefined;
  onBack: (amount: number) => void;
  onStaked: () => void;
  onClose: () => void;
}) {
  const wallet = useActiveWallet();
  const [amount, setAmount] = useState<number | null>(10);
  const [stakeAmt, setStakeAmt] = useState<number | null>(10);
  const [sending, setSending] = useState(false);
  const [skipBack, setSkipBack] = useState(false);
  const [skipStake, setSkipStake] = useState(false);
  const [copied, setCopied] = useState(false);
  const { stake: sendStake, busy: staking, notice } = useStakeAction(call, onStaked);
  const box = useRef<HTMLDivElement>(null);
  const windowLeft = stakeWindowLeft(call.createdTs, now, call.endTs);
  const withStake = G2_ENABLED;
  const total = withStake ? 4 : 3;

  useEffect(() => {
    if (backed) setSending(false);
  }, [backed]);
  useEffect(() => {
    const done = (e: Event) => !(e as CustomEvent<{ ok: boolean }>).detail.ok && setSending(false);
    window.addEventListener("crier:buy-done", done);
    return () => window.removeEventListener("crier:buy-done", done);
  }, []);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("button[data-primary]")?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const backDone = backed || skipBack;
  const stakeDone = !!stake || skipStake || windowLeft <= 0;
  const backState: StepState = backed ? "done" : skipBack ? "done" : "active";
  const stakeState: StepState = !withStake ? "todo" : stake ? "done" : !backDone ? "todo" : stakeDone ? "done" : "active";
  const shareState: StepState = backDone && (!withStake || stakeDone) ? "active" : "todo";
  const doneCount = 1 + (backDone ? 1 : 0) + (withStake && stakeDone ? 1 : 0);
  const text = shareText(call);
  const iconBtn = "grid h-10 w-10 place-items-center rounded-full hover:bg-paper-deep";

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60" onClick={onClose} aria-hidden />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-title"
        data-testid="post-publish"
        className="sheet-in sm-popup relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-paper px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:max-w-[600px] sm:rounded-[28px] sm:px-8 sm:pt-8 sm:shadow-[10px_10px_0_0_var(--color-accent)]"
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-ink/20 sm:hidden" aria-hidden />
        <div className="flex items-start gap-4">
          <span className="pop-in relative grid h-16 w-16 shrink-0 place-items-center">
            <Star spikes={12} className="absolute inset-0 h-16 w-16 text-accent" />
            <Icon name="check" className="relative h-7 w-7" strokeWidth={2.6} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] font-bold tracking-[0.16em] text-ok uppercase">
              Step {doneCount} of {total} done
            </p>
            <h2 id="pp-title" className="display mt-1 text-[28px] sm:text-[40px]">
              Your call is live.
            </h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-paper-deep">
            <Icon name="plus" className="h-6 w-6 rotate-45" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-ink px-4 py-3.5 text-paper">
          <p className="text-[17px] font-semibold" suppressHydrationWarning>
            {call.headline} by {etDeadline(call.endTs)}
          </p>
          <p className="mt-0.5 font-mono text-[12px] text-accent">
            Market created
            {sig && (
              <>
                {" · "}
                <a href={explorerTx(sig)} target="_blank" rel="noreferrer" className="hover:underline">
                  View transaction ↗
                </a>
              </>
            )}
          </p>
        </div>

        <ol className="mt-5">
          <Step n={1} title="Call is live" state="done" />
          <Step n={2} title={backed ? "Backed" : "Back it"} state={backState} right={skipBack && !backed ? <span className="text-[14px] text-muted">Skipped</span> : undefined}>
            <p className="text-[15px] text-ink-soft">Be the first Back. Followers see the caller’s own position.</p>
            <ChipAmount className="mt-3" options={[5, 10, 25]} value={amount} onChange={setAmount} disabled={sending} />
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                data-primary
                data-testid="pp-back"
                disabled={!amount || sending || wallet.status !== "ready"}
                onClick={() => {
                  if (!amount) return;
                  setSending(true);
                  onBack(amount);
                }}
                className="press flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-accent text-[17px] font-semibold text-ink hover:bg-accent-deep disabled:opacity-40"
              >
                {sending ? (
                  <>
                    <Icon name="spinner" className="h-5 w-5" /> Backing…
                  </>
                ) : (
                  <>
                    <Icon name="arrowUp" className="h-5 w-5" /> Back {amount ? n2(amount) : ""} mUSDC
                  </>
                )}
              </button>
              <button type="button" onClick={() => setSkipBack(true)} className="min-h-11 px-2 text-[16px] text-ink-soft hover:text-ink">
                Skip
              </button>
            </div>
          </Step>
          {withStake && (
            <Step
              n={3}
              title={stake ? `Staked ${n2(toUsdc(stake.amount))} mUSDC` : "Stake"}
              state={stakeState}
              right={
                !stake && windowLeft > 0 ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[13px] text-muted" suppressHydrationWarning>
                    <Icon name="hourglass" className="h-4 w-4" /> {mmss(windowLeft)}
                  </span>
                ) : !stake && windowLeft <= 0 ? (
                  <span className="text-[14px] text-muted">Window closed</span>
                ) : undefined
              }
            >
              <p className="text-[15px] text-ink-soft">Right → it comes back. Wrong → it goes to the Crier treasury. Shows as a badge.</p>
              <ChipAmount className="mt-3" options={[5, 10, 25]} value={stakeAmt} onChange={setStakeAmt} max={STAKE_MAX} disabled={staking} />
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  disabled={!stakeAmt || stakeAmt > STAKE_MAX || staking || !wallet.publicKey}
                  onClick={() => stakeAmt && void sendStake(stakeAmt)}
                  className="press flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[17px] font-semibold text-paper disabled:opacity-40"
                >
                  <Icon name="lock" className="h-5 w-5" /> {staking ? "Staking…" : `Stake ${stakeAmt ? n2(stakeAmt) : ""} mUSDC`}
                </button>
                <button type="button" onClick={() => setSkipStake(true)} className="min-h-11 px-2 text-[16px] text-ink-soft hover:text-ink">
                  Skip
                </button>
              </div>
              {notice && !notice.ok && <p className="mt-2 text-[14px] text-rust">{notice.text}</p>}
            </Step>
          )}
          <Step
            n={withStake ? 4 : 3}
            title="Share"
            state={shareState}
            right={
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={copied ? "Link copied" : "Copy link"}
                  className={iconBtn}
                  onClick={async () => {
                    await navigator.clipboard.writeText(url).catch(() => {});
                    setCopied(true);
                  }}
                >
                  <Icon name={copied ? "check" : "link"} className="h-5 w-5" />
                </button>
                <a aria-label="Post on X" className={iconBtn} href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">
                  <Icon name="share" className="h-5 w-5" />
                </a>
                <a aria-label="Send to Telegram" className={iconBtn} href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
                  <Icon name="send" className="h-5 w-5" />
                </a>
              </span>
            }
          />
        </ol>

        <button type="button" onClick={onClose} className="mt-2 inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold hover:underline">
          Go to call page <Icon name="chevronRight" className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
