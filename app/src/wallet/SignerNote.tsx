"use client";
import { useActiveWallet } from "./WalletContext";
import { openWalletMenu } from "./WalletOptions";
import { signerLabel } from "./state";

/** One line under a sign button: which wallet signs, and what to do if it is not connected. */
export function SignerNote({ className = "" }: { className?: string }) {
  const w = useActiveWallet();
  const s = w.signer;
  const link = "font-semibold underline underline-offset-2";
  return (
    <p className={`text-center text-[13px] opacity-80 ${className}`} data-testid={s.kind === "burner" ? "wallet-hint" : "wallet-signer"} data-signer={s.kind}>
      {signerLabel(s)}{" "}
      {s.kind === "burner" && (
        <button type="button" data-testid="use-own-wallet" onClick={openWalletMenu} className={link}>
          Use your own wallet
        </button>
      )}
      {s.kind === "pending" && (
        <>
          {!s.connecting && (
            <>
              <button type="button" data-testid="retry-connect" onClick={w.retryConnect} className={link}>
                Connect {s.name}
              </button>{" "}
              or{" "}
            </>
          )}
          <button type="button" data-testid="switch-to-instant" onClick={w.switchToInstant} className={link}>
            {s.connecting ? "cancel and use the instant wallet" : "use the instant wallet"}
          </button>
        </>
      )}
    </p>
  );
}
