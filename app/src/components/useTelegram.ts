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

/** A signed one-time link waiting for the user to press Start in the bot. */
export interface PendingLink {
  url: string;
  /** The same thing as a message, for when the deep link does not open the app. */
  command: string;
  until: number;
}

const LINK_TTL_MS = 10 * 60_000;
const POLL_MS = 3_000;

/** A3: whether the Crier bot is configured and linked to the active wallet, plus the link action. */
export function useTelegram() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? "";
  const [state, setState] = useState<TelegramState | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingLink | null>(null);

  const load = useCallback(
    () =>
      fetch(`/api/telegram/link?wallet=${me}`, { cache: "no-store" })
        .then((r) => r.json() as Promise<TelegramState>)
        .then((s) => {
          setState(s);
          return s;
        })
        .catch(() => {
          setState(null);
          return null;
        }),
    [me],
  );
  useEffect(() => {
    void load();
  }, [load]);

  // While a link is pending, watch for the bot to confirm it.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => {
      if (Date.now() > pending.until) return setPending(null);
      void load().then((s) => {
        if (!s?.linked) return;
        setPending(null);
        toast("ok", "Telegram linked. Alerts are on.");
      });
    }, POLL_MS);
    return () => clearInterval(t);
  }, [pending, load]);

  /**
   * Signs a one-time code and opens the bot; it links this wallet on /start.
   * Phones block window.open after the wallet round trip, so the link also stays
   * on the card as a real anchor the user can tap.
   */
  const link = useCallback(async () => {
    setBusy(true);
    try {
      const { url } = await postSigned<{ url: string }>("/api/telegram/link", await signAction(wallet, "tg-link", {}));
      const code = new URL(url).searchParams.get("start") ?? "";
      setPending({ url, command: `/start ${code}`, until: Date.now() + LINK_TTL_MS });
      window.open(url, "_blank", "noopener");
    } catch (e) {
      toast("error", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [wallet]);

  return { state, busy, link, pending, reload: load };
}
