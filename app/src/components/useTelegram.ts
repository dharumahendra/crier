"use client";
import { useCallback, useEffect, useState } from "react";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { toast } from "./Toast";

export interface TelegramState {
  enabled: boolean;
  linked: boolean;
  bot: string | null;
}

/** A3: whether the Crier bot is configured and linked to the active wallet, plus the link action. */
export function useTelegram() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? "";
  const [state, setState] = useState<TelegramState | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/telegram/link?wallet=${me}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setState)
      .catch(() => setState(null));
  }, [me]);
  useEffect(load, [load]);

  /** Signs a one-time code and opens the bot; it links this wallet on /start. */
  const link = useCallback(async () => {
    setBusy(true);
    try {
      const { url } = await postSigned<{ url: string }>("/api/telegram/link", await signAction(wallet, "tg-link", {}));
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [wallet]);

  return { state, busy, link, reload: load };
}
