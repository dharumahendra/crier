"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { decodePriceUpdateV2, priceToNumber, FEEDS, type AssetSymbol } from "@crier/core";
import type { SnapshotDto } from "@/lib/server/chain";
import type { PhoenixSummary } from "@/lib/phoenix";
import { useActiveWallet } from "@/wallet/WalletContext";

/** Calls + caller records from the chain (via the cached API route). */
export function useSnapshot(intervalMs = 15_000) {
  const [data, setData] = useState<SnapshotDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/snapshot", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
      setData(j);
      setError(null);
      window.dispatchEvent(new CustomEvent("crier:rpc", { detail: { ok: true } }));
    } catch (e) {
      setError((e as Error).message);
      // C6: the RPC-busy bar listens for this.
      window.dispatchEvent(new CustomEvent("crier:rpc", { detail: { ok: false } }));
    }
  }, []);
  useEffect(() => {
    void load();
    const t = setInterval(load, intervalMs);
    const retry = () => void load();
    window.addEventListener("crier:rpc-retry", retry);
    return () => {
      clearInterval(t);
      window.removeEventListener("crier:rpc-retry", retry);
    };
  }, [load, intervalMs]);
  return { data, error, reload: load };
}

export interface LivePrice {
  price: number;
  publishTime: number;
}

/** Live price straight from the Pyth sponsor account that settles the call. */
export function useLivePrice(asset: AssetSymbol | null) {
  const { connection } = useActiveWallet();
  const [live, setLive] = useState<LivePrice | null>(null);
  const [history, setHistory] = useState<LivePrice[]>([]);
  const last = useRef(0);

  useEffect(() => {
    if (!asset) return;
    const feed = FEEDS[asset];
    let cancelled = false;
    const push = (data: Buffer) => {
      const p = decodePriceUpdateV2(data);
      if (p.publishTime <= last.current) return;
      last.current = p.publishTime;
      const point = { price: priceToNumber(p.price, p.expo), publishTime: p.publishTime };
      setLive(point);
      setHistory((h) => [...h.slice(-500), point]);
    };
    connection.getAccountInfo(feed.priceAccount).then((i) => {
      if (!cancelled && i) push(i.data);
    });
    const sub = connection.onAccountChange(feed.priceAccount, (info) => push(info.data), { commitment: "confirmed" });
    // Websocket fallback: poll every 10 s in case the subscription drops.
    const poll = setInterval(async () => {
      const i = await connection.getAccountInfo(feed.priceAccount).catch(() => null);
      if (i) push(i.data);
    }, 10_000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      void connection.removeAccountChangeListener(sub);
    };
  }, [asset, connection]);

  return { live, history };
}

export function useNow(tickMs = 1000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), tickMs);
    return () => clearInterval(t);
  }, [tickMs]);
  return now;
}

/** Phoenix perp mark price for the asset (mainnet, public API via /api/phoenix). */
export function usePhoenix(asset: AssetSymbol | null, intervalMs = 15_000) {
  const [data, setData] = useState<PhoenixSummary | null>(null);
  useEffect(() => {
    const symbol = asset ? FEEDS[asset].phoenixSymbol : null;
    if (!symbol) return;
    let stop = false;
    const load = () =>
      fetch(`/api/phoenix?symbol=${symbol}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => !stop && j && setData(j))
        .catch(() => {});
    void load();
    const t = setInterval(load, intervalMs);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [asset, intervalMs]);
  return data;
}