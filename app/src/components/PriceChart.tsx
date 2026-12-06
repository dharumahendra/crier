"use client";
import { useEffect, useRef, useState } from "react";
import {
  ColorType,
  LineSeries,
  LineStyle,
  createChart,
  type AutoscaleInfo,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { AssetSymbol } from "@crier/core";
import type { LivePrice } from "./hooks";

const PAPER = "#f2eee6";
const ACCENT = "#ff6000";
const DIM = "#8a847b";
const REF = "#4a4642";

type Point = { time: UTCTimestamp; value: number };

const toPoints = (rows: { time: number; value: number }[]): Point[] => {
  const m = new Map<number, number>();
  for (const r of rows) m.set(r.time, r.value);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v }));
};

/**
 * Pyth (on-chain, settles the call) over a Coinbase reference, drawn on the
 * black chart card. The target, and the settled price once known, stay in view.
 */
export function PriceChart({
  asset,
  target,
  history,
  settled = null,
}: {
  asset: AssetSymbol;
  target: number;
  history: LivePrice[];
  settled?: number | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const pyth = useRef<ISeriesApi<"Line"> | null>(null);
  const ref = useRef<ISeriesApi<"Line"> | null>(null);
  const [reference, setReference] = useState<Point[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/history?asset=${asset}`)
      .then((r) => r.json())
      .then((j) => {
        if (!cancelled) setReference(toPoints(j.points ?? []).slice(-120));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [asset]);

  useEffect(() => {
    if (!box.current) return;
    const keep = [target, ...(settled !== null ? [settled] : [])];
    const keepTarget = (base: () => AutoscaleInfo | null): AutoscaleInfo | null => {
      const b = base();
      if (!b?.priceRange) return b;
      return {
        ...b,
        priceRange: {
          minValue: Math.min(b.priceRange.minValue, ...keep.map((k) => k * 0.998)),
          maxValue: Math.max(b.priceRange.maxValue, ...keep.map((k) => k * 1.002)),
        },
      };
    };
    const c = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: DIM,
        fontFamily: "var(--font-jetbrains), ui-monospace, monospace",
        fontSize: 11,
      },
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { horzLine: { labelBackgroundColor: ACCENT }, vertLine: { labelBackgroundColor: ACCENT } },
      handleScroll: false,
      handleScale: false,
    });
    const r = c.addSeries(LineSeries, {
      color: REF,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
      autoscaleInfoProvider: keepTarget,
    });
    const p = c.addSeries(LineSeries, {
      color: PAPER,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerBackgroundColor: ACCENT,
      autoscaleInfoProvider: keepTarget,
    });
    p.createPriceLine({ price: target, color: ACCENT, lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "TARGET" });
    if (settled !== null) {
      p.createPriceLine({ price: settled, color: PAPER, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: "SETTLED" });
    }
    chart.current = c;
    pyth.current = p;
    ref.current = r;
    return () => {
      c.remove();
      chart.current = null;
      pyth.current = null;
      ref.current = null;
    };
  }, [target, settled]);

  useEffect(() => {
    const live = toPoints(history.map((h) => ({ time: h.publishTime, value: h.price })));
    ref.current?.setData(reference);
    pyth.current?.setData(live);
    if (reference.length || live.length) chart.current?.timeScale().fitContent();
  }, [reference, history]);

  return (
    <figure>
      <div ref={box} className="h-60 w-full sm:h-80" role="img" aria-label={`${asset} price chart with the target at ${target}`} />
      <figcaption className="mt-3 font-mono text-[11px] leading-relaxed text-paper/45">
        White: the Pyth {asset}/USD account that settles this call, live while this page is open. Grey: Coinbase 1-minute
        reference. Orange dashes: the target.
      </figcaption>
    </figure>
  );
}
