"use client";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { explorerTx } from "@/lib/env";
import { Check, CheckCircle } from "./ui";

export type TxStage = "signing" | "pending" | "success";
export interface TxState {
  stage: TxStage;
  /** Shown once it lands, e.g. "Backed for $5". */
  title?: string;
  detail?: string;
  sig?: string;
}

const STEPS = ["Quote locked", "Signed in wallet", "Confirmed"] as const;

function Spark() {
  return (
    <svg viewBox="0 0 24 24" className="spin h-5 w-5 text-accent" aria-hidden fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
    </svg>
  );
}

/** Pending → success sheet over the page for every transaction. */
export function TxSheet({ tx, onClose, onShare }: { tx: TxState; onClose: () => void; onShare?: () => void }) {
  const done = tx.stage === "success";
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(onClose, 2600);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", esc);
    };
  }, [done, onClose]);

  const reached = tx.stage === "signing" ? 1 : tx.stage === "pending" ? 2 : 3;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center" role="presentation">
      <div className="scrim-in absolute inset-0 bg-ink/60 backdrop-blur-[6px]" onClick={done ? onClose : undefined} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-live="polite"
        aria-label={done ? tx.title : "Transaction in progress"}
        data-testid="tx-sheet"
        className="rise-in relative z-[61] w-full max-w-[560px] rounded-[28px] bg-ink px-6 pt-8 pb-7 text-paper shadow-2xl sm:px-10"
      >
        <div className="relative mx-auto grid h-28 w-28 place-items-center">
          {done ? (
            <>
              <span className="absolute inset-0 rounded-full border-[6px] border-paper" />
              <Check draw className="h-12 w-12 text-paper" />
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                return (
                  <span
                    key={i}
                    className="confetti"
                    style={{ left: "50%", top: "50%", ["--dx" as string]: `${Math.cos(a) * 90}px`, ["--dy" as string]: `${Math.sin(a) * 90}px` }}
                  />
                );
              })}
            </>
          ) : (
            <svg viewBox="0 0 100 100" className="spin h-28 w-28" aria-hidden>
              <circle cx="50" cy="50" r="44" fill="none" stroke="#2a2a2a" strokeWidth="8" />
              <circle cx="50" cy="50" r="44" fill="none" stroke="#ff6000" strokeWidth="8" strokeLinecap="round" strokeDasharray="200 300" />
            </svg>
          )}
        </div>
        <h2 className="display mt-6 text-center text-[30px] leading-tight sm:text-[38px]">
          {done ? tx.title : tx.stage === "signing" ? "Sign in your wallet…" : "Confirming on devnet…"}
        </h2>
        <p className="mt-3 text-center text-[16px] text-paper/70">
          {done ? (
            <>
              {tx.detail}
              {tx.sig && (
                <>
                  {" "}
                  Tx{" "}
                  <a href={explorerTx(tx.sig)} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-paper">
                    {tx.sig.slice(0, 3)}…{tx.sig.slice(-3)} ↗
                  </a>
                </>
              )}
            </>
          ) : tx.stage === "signing" ? (
            "Approve the transaction to send it."
          ) : (
            "Signed · sending via RPC. Usually ~2 seconds."
          )}
        </p>
        <ul className="mx-auto mt-6 w-fit space-y-2.5 font-mono text-[15px]">
          {STEPS.map((s, i) => (
            <li key={s} className={`flex items-center gap-3 ${i < reached ? "text-paper" : "text-paper/60"}`}>
              {i < reached ? <CheckCircle className="h-5 w-5" /> : i === reached ? <Spark /> : <span className="h-5 w-5 rounded-full border border-paper/30" />}
              {s}
            </li>
          ))}
        </ul>
        {done && onShare && (
          <button type="button" onClick={onShare} className="press mt-7 w-full rounded-2xl bg-accent py-4 text-[17px] font-semibold text-ink hover:bg-accent-deep">
            Share your position
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
