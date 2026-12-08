"use client";
import { createPortal } from "react-dom";
import { explorerTx } from "@/lib/env";
import { Icon } from "./ui";

export type TxStage = "signing" | "pending" | "success";
export interface TxState {
  stage: TxStage;
  /** Shown once it lands, e.g. "Backed for $5". */
  title?: string;
  detail?: string;
  sig?: string;
}

/**
 * C6 "transaction running": an ink bar bottom-right (bottom on phones, z:90)
 * while the wallet signs and devnet confirms. Success hands over to a toast.
 */
export function TxSheet({ tx }: { tx: TxState; onClose?: () => void; onShare?: () => void }) {
  if (tx.stage === "success") return null;
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      data-testid="tx-sheet"
      className="toast-in fixed inset-x-3 bottom-3 z-[90] flex items-center gap-3 rounded-2xl bg-ink px-5 py-4 text-paper shadow-[0_20px_50px_-20px_rgb(0_0_0/0.6)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[440px]"
    >
      <Icon name="spinner" className="h-5 w-5 shrink-0" />
      <p className="min-w-0 flex-1 text-[16px] font-medium">
        {tx.stage === "signing" ? "Approve it in your wallet…" : "Confirming on Solana devnet… usually under 5s."}
      </p>
      {tx.sig && (
        <a href={explorerTx(tx.sig)} target="_blank" rel="noreferrer" className="shrink-0 rounded-full border border-paper/60 px-3 py-1.5 text-[14px] font-semibold hover:bg-paper hover:text-ink">
          View transaction ↗
        </a>
      )}
    </div>,
    document.body,
  );
}
