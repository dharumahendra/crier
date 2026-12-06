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

const INK = "#1b1740";
const MUTED = "#6b6f86";
const RULE = "#c9cfdc";
const BRASS = "#c98a12";
const REF = "#9aa0b8";

type Point = { time: UTCTimestamp; value: number };

const toPoints = (rows: { time: number; value: number }[]): Point[] => {
  const m = new Map<number, number>();
  for (const r of rows) m.set(r.time, r.value);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ time: t as UTCTimestamp, value: v }));
};

/** Pyth (on-chain, settles the call) over a Coinbase reference, with the target line always in view. */
export function PriceChart({ asset, target, history }: { asset: AssetSymbol; target: number; history: LivePrice[] }) {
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
    const keepTarget = (base: () => AutoscaleInfo | null): AutoscaleInfo | null => {
      const b = base();
      if (!b?.priceRange) return b;
      return {
        ...b,
        priceRange: {
          minValue: Math.min(b.priceRange.minValue, target * 0.998),
          maxValue: Math.max(b.priceRange.maxValue, target * 1.002),
        },
      };
    };
    const c = createChart(box.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: MUTED, fontFamily: "inherit" },
      grid: { vertLines: { visible: false }, horzLines: { color: RULE, style: LineStyle.Dotted } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { horzLine: { labelBackgroundColor: INK }, vertLine: { labelBackgroundColor: INK } },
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
      color: INK,
      lineWidth: 3,
      priceLineVisible: false,
      lastValueVisible: true,
      autoscaleInfoProvider: keepTarget,
    });
    p.createPriceLine({ price: target, color: BRASS, lineWidth: 2, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "target" });
    chart.current = c;
    pyth.current = p;
    ref.current = r;
    return () => {
      c.remove();
      chart.current = null;
      pyth.current = null;
      ref.current = null;
    };
  }, [target]);

  useEffect(() => {
    const live = toPoints(history.map((h) => ({ time: h.publishTime, value: h.price })));
    ref.current?.setData(reference);
    pyth.current?.setData(live);
    if (reference.length || live.length) chart.current?.timeScale().fitContent();
  }, [reference, history]);

  return (
    <figure>
      <div ref={box} className="h-56 w-full sm:h-64" role="img" aria-label={`${asset} price chart with the target at ${target}`} />
      <figcaption className="mt-1 text-xs text-muted">
        Dark line: the Pyth price account that settles this call, live while this page is open. Grey line: Coinbase 1-minute
        reference. Dashed line: the target.
      </figcaption>
    </figure>
  );
}
