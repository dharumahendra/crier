"use client";
import { useEffect, useState } from "react";

interface SeasonLite {
  callers?: { caller: string; edgePts: number }[];
  traders?: { wallet: string; pnl: number }[];
}

function useSeasonData() {
  const [s, setS] = useState<SeasonLite | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/season")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: SeasonLite | null) => live && setS(j))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** A caller's place on this week's season board (null when not ranked or not loaded). */
export function useSeasonRank(caller: string) {
  const s = useSeasonData();
  const i = s?.callers?.findIndex((c) => c.caller === caller) ?? -1;
  return i >= 0 ? i + 1 : null;
}

/** A wallet's best standing this season: as a trader (P&L) or as a caller (edge). */
export function useSeasonStanding(wallet: string | null): { board: "traders" | "callers"; rank: number; score: string } | null {
  const s = useSeasonData();
  if (!wallet || !s) return null;
  const t = s.traders?.findIndex((r) => r.wallet === wallet) ?? -1;
  const c = s.callers?.findIndex((r) => r.caller === wallet) ?? -1;
  if (t >= 0 && (c < 0 || t <= c)) {
    const pnl = s.traders![t].pnl;
    return { board: "traders", rank: t + 1, score: `${pnl >= 0 ? "+" : "−"}${Math.abs(pnl).toFixed(2)} mUSDC` };
  }
  if (c >= 0) return { board: "callers", rank: c + 1, score: `${s.callers![c].edgePts >= 0 ? "+" : "−"}${Math.abs(s.callers![c].edgePts).toFixed(1)} pts edge` };
  return null;
}
