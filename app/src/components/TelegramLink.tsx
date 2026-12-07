"use client";
import { useEffect, useState } from "react";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { toast } from "./Toast";

/** A3: link the active wallet to the Crier Telegram bot (shown only when the bot is configured). */
export function TelegramLink() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? null;
  const [state, setState] = useState<{ enabled: boolean; linked: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!me) return;
    fetch(`/api/telegram/link?wallet=${me}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState(null));
  }, [me]);
  if (!state?.enabled || !me) return null;
  return (
    <div className="mt-5 border-t border-white/10 pt-4" data-testid="telegram-link">
      {state.linked ? (
        <p className="text-[14px] text-paper/70">Telegram alerts are on. Send /stop to the bot to turn them off.</p>
      ) : (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const { url } = await postSigned<{ url: string }>("/api/telegram/link", await signAction(wallet, "tg-link", {}));
                window.open(url, "_blank", "noopener");
              } catch (e) {
                toast("error", (e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="press w-full rounded-2xl border border-white/25 px-5 py-3 text-[15px] font-semibold hover:border-white/60 disabled:opacity-50"
          >
            {busy ? "Opening Telegram…" : "Notify me on Telegram"}
          </button>
          <p className="mt-2 text-[12px] text-paper/55">15 minutes before your calls end, when they settle, and when callers you follow post.</p>
        </>
      )}
    </div>
  );
}
