"use client";
import { useEffect, useState } from "react";

/** A caller's place on this week's season board (null when not ranked or not loaded). */
export function useSeasonRank(caller: string) {
  const [rank, setRank] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/season")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { callers?: { caller: string }[] } | null) => {
        const i = s?.callers?.findIndex((c) => c.caller === caller) ?? -1;
        if (live) setRank(i >= 0 ? i + 1 : null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [caller]);
  return rank;
}
