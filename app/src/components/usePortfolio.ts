"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchBalances, portfolioTotals, positionsFor, type Balance } from "@crier/core";
import { getClients } from "@/lib/clients";
import { useActiveWallet } from "@/wallet/WalletContext";
import { useSnapshot } from "./hooks";

/** A1: the active wallet's positions on every Crier call, refreshed every `intervalMs`. */
export function usePortfolio(intervalMs = 20_000) {
  const { publicKey, connection } = useActiveWallet();
  const { data } = useSnapshot(intervalMs);
  const [balances, setBalances] = useState<Map<string, Balance> | null>(null);
  const [error, setError] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const owner = publicKey?.toBase58() ?? null;
  const markets = useMemo(() => (data?.calls ?? []).map((c) => c.market).join(","), [data]);

  const load = useCallback(async () => {
    if (!publicKey || !markets) return;
    try {
      setBalances(await fetchBalances(connection, getClients(), publicKey, markets.split(",")));
      setError(false);
      setAt(Math.floor(Date.now() / 1000));
    } catch {
      setError(true);
    }
    // owner (string) keys the effect; publicKey is the same wallet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, markets, connection]);

  useEffect(() => {
    setBalances(null);
  }, [owner]);
  useEffect(() => {
    void load();
    const t = setInterval(load, intervalMs);
    return () => clearInterval(t);
  }, [load, intervalMs]);

  const positions = useMemo(() => (data && balances ? positionsFor(data.calls, balances) : null), [data, balances]);
  const totals = useMemo(() => (positions ? portfolioTotals(positions) : null), [positions]);
  return { owner, positions, totals, error, at, reload: load, loading: !!owner && positions === null && !error };
}
