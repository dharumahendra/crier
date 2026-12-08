"use client";
import { useEffect, useState } from "react";
import type { AssetSymbol } from "@crier/core";
import type { LandingDto } from "@/lib/landing";

/** Volume per call, thesis texts and caller activity for the landing (refreshed every 30 s). */
export function useLanding() {
  const [data, setData] = useState<LandingDto | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/landing", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => !stop && j && !j.error && setData(j))
        .catch(() => {});
    void load();
    const t = setInterval(load, 30_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);
  return data;
}

export interface Point {
  time: number;
  value: number;
}

/** Recent 1-minute closes per asset, for sparklines only (never for settlement). */
export function useHistory() {
  const [h, setH] = useState<Partial<Record<AssetSymbol, Point[]>>>({});
  useEffect(() => {
    let stop = false;
    for (const a of ["SOL", "BTC"] as AssetSymbol[]) {
      fetch(`/api/history?asset=${a}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => !stop && j?.points?.length && setH((p) => ({ ...p, [a]: j.points as Point[] })))
        .catch(() => {});
    }
    return () => {
      stop = true;
    };
  }, []);
  return h;
}

/** Path for a small line chart; the domain always includes `target` so the dashed line stays inside. */
export function sparkPath(points: Point[], w: number, h: number, target?: number) {
  if (points.length < 2) return null;
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  if (target !== undefined) {
    lo = Math.min(lo, target);
    hi = Math.max(hi, target);
  }
  const pad = (hi - lo) * 0.12 || 1;
  lo -= pad;
  hi += pad;
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => h - ((v - lo) / (hi - lo)) * h;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const last = points[points.length - 1];
  return { d, end: { x: w, y: y(last.value) }, targetY: target !== undefined ? y(target) : null };
}

export const initials = (s: string) => s.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
