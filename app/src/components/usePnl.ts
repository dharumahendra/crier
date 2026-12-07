"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { pnlSummary, type CostBasis, type PortfolioPosition } from "@crier/core";

/** A1 stage 2: cost basis from the server's per-wallet index (F3), joined with positions held now. */
export function usePnl(owner: string | null, positions: PortfolioPosition[] | null, intervalMs = 30_000) {
  const [basis, setBasis] = useState<Record<string, CostBasis> | null>(null);
  const load = useCallback(async () => {
    if (!owner) return;
    const r = await fetch(`/api/me/pnl?wallet=${owner}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setBasis((await r.json()).basis);
  }, [owner]);
  useEffect(() => {
    setBasis(null);
    void load();
    const t = setInterval(load, intervalMs);
    return () => clearInterval(t);
  }, [load, intervalMs]);

  return useMemo(() => {
    if (!basis || !positions) return null;
    const held = new Map(positions.map((p) => [p.market, p.status === "won" ? p.claimableUsdc : (p.valueUsdc ?? 0)]));
    return pnlSummary(new Map(Object.entries(basis)), held);
  }, [basis, positions]);
}

export const fmtPnl = (v: number) => `${v > 0.004 ? "+" : v < -0.004 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
export const pnlTone = (v: number) => (v > 0.004 ? "text-ok" : v < -0.004 ? "text-rust" : "");
