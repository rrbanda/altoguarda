"use client";

import { useEffect, useRef, memo } from "react";
import {
  createChart,
  type IChartApi,
  ColorType,
  LineStyle,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  type CandlestickData,
  type Time,
} from "lightweight-charts";
import { cn } from "@/lib/utils";

/* ── Types ────────────────────────────────────────────────────── */

export interface CandleData {
  time: string; // "YYYY-MM-DD"
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface PriceLine {
  price: number;
  color: string;
  label: string;
  style?: "solid" | "dashed" | "dotted";
}

/** Continuous overlay (e.g. SMA50 / SMA200) plotted on the same price scale. */
export interface ChartOverlay {
  id: string;
  color: string;
  data: Array<{ time: string; value: number }>;
  lineWidth?: number;
  style?: "solid" | "dashed" | "dotted";
  title?: string;
}

interface PriceChartProps {
  data: CandleData[];
  lines?: PriceLine[];
  overlays?: ChartOverlay[];
  height?: number;
  className?: string;
  showVolume?: boolean;
  mini?: boolean;
  /** When set, visible window focuses the last N bars while full data still feeds SMAs. */
  visibleBars?: number;
}

function getChartColors(isDark: boolean) {
  return {
    bg: "transparent",
    text: isDark ? "#6b7280" : "#94a3b8",
    grid: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)",
    border: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
    upColor: isDark ? "#34d399" : "#10b981",
    downColor: isDark ? "#f87171" : "#ef4444",
    upWick: isDark ? "#34d399" : "#10b981",
    downWick: isDark ? "#f87171" : "#ef4444",
    volumeUp: isDark ? "rgba(52,211,153,0.15)" : "rgba(16,185,129,0.15)",
    volumeDown: isDark ? "rgba(248,113,113,0.15)" : "rgba(239,68,68,0.15)",
    crosshair: isDark ? "#525252" : "#94a3b8",
  };
}

const lineStyleMap = {
  solid: LineStyle.Solid,
  dashed: LineStyle.Dashed,
  dotted: LineStyle.Dotted,
};

/* ── Component ────────────────────────────────────────────────── */

export const PriceChart = memo(function PriceChart({
  data,
  lines = [],
  overlays = [],
  height = 300,
  className,
  showVolume = true,
  mini = false,
  visibleBars,
}: PriceChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current || data.length === 0) return;

    const isDark =
      document.documentElement.classList.contains("dark") ||
      (!document.documentElement.classList.contains("light") &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    const colors = getChartColors(isDark);

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: colors.bg },
        textColor: colors.text,
        fontFamily: "var(--font-sans, system-ui, sans-serif)",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: colors.grid },
        horzLines: { color: colors.grid },
      },
      crosshair: mini
        ? { mode: 0 }
        : {
            vertLine: {
              color: colors.crosshair,
              width: 1,
              style: LineStyle.Dashed,
              labelVisible: true,
            },
            horzLine: {
              color: colors.crosshair,
              width: 1,
              style: LineStyle.Dashed,
              labelVisible: true,
            },
          },
      rightPriceScale: {
        borderColor: colors.border,
        visible: !mini,
      },
      timeScale: {
        borderColor: colors.border,
        visible: !mini,
        timeVisible: false,
      },
      handleScroll: !mini,
      handleScale: !mini,
    });

    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: colors.upColor,
      downColor: colors.downColor,
      borderVisible: false,
      wickUpColor: colors.upWick,
      wickDownColor: colors.downWick,
    });

    const chartData: CandlestickData<Time>[] = data.map((d) => ({
      time: d.time as Time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));

    candleSeries.setData(chartData);

    for (const overlay of overlays) {
      if (overlay.data.length === 0) continue;
      const series = chart.addSeries(LineSeries, {
        color: overlay.color,
        lineWidth: (overlay.lineWidth ?? 1) as 1 | 2 | 3 | 4,
        lineStyle: lineStyleMap[overlay.style ?? "solid"],
        priceLineVisible: false,
        lastValueVisible: !mini,
        title: mini ? "" : (overlay.title ?? overlay.id),
        crosshairMarkerVisible: false,
      });
      series.setData(
        overlay.data.map((p) => ({
          time: p.time as Time,
          value: p.value,
        }))
      );
    }

    for (const line of lines) {
      candleSeries.createPriceLine({
        price: line.price,
        color: line.color,
        lineWidth: 1,
        lineStyle: lineStyleMap[line.style ?? "dashed"],
        axisLabelVisible: !mini,
        title: mini ? "" : line.label,
      });
    }

    if (showVolume && !mini) {
      const volumeSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "volume",
      });

      chart.priceScale("volume").applyOptions({
        scaleMargins: { top: 0.85, bottom: 0 },
      });

      volumeSeries.setData(
        data.map((d) => ({
          time: d.time as Time,
          value: d.volume ?? 0,
          color: d.close >= d.open ? colors.volumeUp : colors.volumeDown,
        }))
      );
    }

    if (visibleBars && visibleBars > 0 && data.length > visibleBars) {
      chart.timeScale().setVisibleLogicalRange({
        from: data.length - visibleBars,
        to: data.length - 1 + 2,
      });
    } else {
      chart.timeScale().fitContent();
    }

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        chart.applyOptions({ width: entry.contentRect.width });
      }
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [data, lines, overlays, height, showVolume, mini, visibleBars]);

  return (
    <div
      ref={containerRef}
      className={cn("overflow-hidden rounded-xl", className)}
      style={{ height }}
    />
  );
});
