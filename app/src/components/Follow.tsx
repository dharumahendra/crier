"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { postSigned, signAction } from "@/lib/signed";
import { useActiveWallet } from "@/wallet/WalletContext";
import { toast } from "./Toast";

/** B3: one shared copy of "who does this wallet follow", so every button stays in step. */
let state: { wallet: string | null; set: Set<string>; loaded: boolean } = { wallet: null, set: new Set(), loaded: false };
const subs = new Set<() => void>();
const emit = (next: typeof state) => {
  state = next;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const SERVER = { wallet: null, set: new Set<string>(), loaded: false };

export function useFollowing() {
  const wallet = useActiveWallet();
  const me = wallet.publicKey?.toBase58() ?? null;
  const snap = useSyncExternalStore(subscribe, () => state, () => SERVER);

  useEffect(() => {
    if (!me || state.wallet === me) return;
    emit({ wallet: me, set: new Set(), loaded: false });
    fetch(`/api/follow?wallet=${me}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => state.wallet === me && emit({ wallet: me, set: new Set(j.following ?? []), loaded: true }))
      .catch(() => state.wallet === me && emit({ ...state, loaded: true }));
  }, [me]);

  const toggle = useCallback(
    async (caller: string) => {
      if (!me) throw new Error("Wallet is still loading.");
      const on = !state.set.has(caller);
      const prev = state;
      const next = new Set(state.set);
      if (on) next.add(caller);
      else next.delete(caller);
      emit({ ...state, set: next }); // optimistic
      try {
        const r = await postSigned<{ following: string[]; followers: number }>("/api/follow", await signAction(wallet, "follow", { caller, on }));
        emit({ wallet: me, set: new Set(r.following), loaded: true });
        return r.followers;
      } catch (e) {
        emit(prev);
        throw e;
      }
    },
    [me, wallet],
  );

  return { following: snap.wallet === me ? snap.set : new Set<string>(), loaded: snap.loaded && snap.wallet === me, toggle, me };
}

export function FollowButton({
  caller,
  dark = false,
  size = "md",
  onCount,
}: {
  caller: string;
  dark?: boolean;
  size?: "sm" | "md";
  onCount?: (n: number) => void;
}) {
  const { following, loaded, toggle, me } = useFollowing();
  const [busy, setBusy] = useState(false);
  if (me === caller) return null;
  const on = following.has(caller);
  const pad = size === "sm" ? "px-3 py-1 text-[13px]" : "px-5 py-2.5 text-[15px]";
  const look = on
    ? dark
      ? "border border-paper/40 text-paper hover:border-paper"
      : "border border-ink/30 text-ink hover:border-ink"
    : dark
      ? "bg-paper text-ink hover:bg-accent"
      : "bg-ink text-paper hover:bg-accent hover:text-ink";
  return (
    <button
      type="button"
      data-testid="follow"
      aria-pressed={on}
      // Until the list loads every button reads "Follow"; a click then would follow instead of unfollow.
      disabled={busy || !me || !loaded}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setBusy(true);
        try {
          const n = await toggle(caller);
          onCount?.(n);
        } catch (err) {
          toast("error", (err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
      className={`press shrink-0 rounded-full font-semibold disabled:opacity-50 ${pad} ${look}`}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}

/** Follower count, refreshed when the button changes it. */
export function useFollowerCount(caller: string) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    fetch(`/api/follow?caller=${caller}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setN(j.followers ?? 0))
      .catch(() => {});
  }, [caller]);
  return [n, setN] as const;
}
