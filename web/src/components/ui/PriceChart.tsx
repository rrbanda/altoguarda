"use client";

import { useMemo, memo } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_ANIMATION,
} from "@/lib/chart/recharts-theme";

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
  visibleBars?: number;
}

/* ── Candle shape (custom Bar renderer) ──────────────────────── */

const CANDLE_COLORS = {
  up: "var(--color-profit-raw)",
  down: "var(--color-loss-raw)",
};

interface CandleShapeProps {
  x: number;
  y: number;
  width: number;
  height: number;
  payload: CandleRow;
  background?: { y: number; height: number };
  yAxis?: { scale: (v: number) => number };
}

function CandleShape(props: CandleShapeProps) {
  const { x, width, payload } = props;
  if (!payload || !payload._yScale) return null;

  const { open, high, low, close, _yScale } = payload;
  const isUp = close >= open;
  const color = isUp ? CANDLE_COLORS.up : CANDLE_COLORS.down;

  const yHigh = _yScale(high);
  const yLow = _yScale(low);
  const yOpen = _yScale(open);
  const yClose = _yScale(close);

  const bodyTop = Math.min(yOpen, yClose);
  const bodyHeight = Math.max(Math.abs(yOpen - yClose), 1);
  const centerX = x + width / 2;

  return (
    <g>
      {/* Upper wick */}
      <line
        x1={centerX}
        y1={yHigh}
        x2={centerX}
        y2={bodyTop}
        stroke={color}
        strokeWidth={1}
      />
      {/* Lower wick */}
      <line
        x1={centerX}
        y1={bodyTop + bodyHeight}
        x2={centerX}
        y2={yLow}
        stroke={color}
        strokeWidth={1}
      />
      {/* Body */}
      <rect
        x={x + 1}
        y={bodyTop}
        width={Math.max(width - 2, 2)}
        height={bodyHeight}
        fill={isUp ? color : color}
        stroke={color}
        strokeWidth={0.5}
        rx={1}
      />
    </g>
  );
}

/* ── OHLC Tooltip ────────────────────────────────────────────── */

function OHLCTooltip(props: { active?: boolean; payload?: Array<{ payload: CandleRow }>; label?: string }) {
  const { active, payload, label } = props;
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  const fmt = (v: number) => v.toFixed(2);
  const isUp = d.close >= d.open;

  return (
    <div style={{ ...CHART_TOOLTIP, minWidth: 140 }}>
      <div style={{ ...CHART_TOOLTIP_LABEL, marginBottom: 4 }}>{label}</div>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "1px 8px", fontSize: 11 }}>
        <span style={{ color: "var(--text-muted)" }}>O</span>
        <span style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{fmt(d.open)}</span>
        <span style={{ color: "var(--text-muted)" }}>H</span>
        <span style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{fmt(d.high)}</span>
        <span style={{ color: "var(--text-muted)" }}>L</span>
        <span style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{fmt(d.low)}</span>
        <span style={{ color: "var(--text-muted)" }}>C</span>
        <span style={{ fontVariantNumeric: "tabular-nums", textAlign: "right", color: isUp ? CANDLE_COLORS.up : CANDLE_COLORS.down, fontWeight: 600 }}>
          {fmt(d.close)}
        </span>
        {d.volume != null && d.volume > 0 && (
          <>
            <span style={{ color: "var(--text-muted)" }}>Vol</span>
            <span style={{ fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
              {d.volume >= 1_000_000
                ? `${(d.volume / 1_000_000).toFixed(1)}M`
                : d.volume >= 1_000
                  ? `${(d.volume / 1_000).toFixed(0)}K`
                  : String(d.volume)}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Internal data shape ─────────────────────────────────────── */

interface CandleRow extends CandleData {
  _bodyBase: number;
  _bodySize: number;
  _yScale: (v: number) => number;
  [key: string]: unknown;
}

const dashMap: Record<string, string> = {
  solid: "0",
  dashed: "6 3",
  dotted: "2 2",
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
  const visibleData = useMemo(() => {
    if (visibleBars && visibleBars > 0 && data.length > visibleBars) {
      return data.slice(data.length - visibleBars);
    }
    return data;
  }, [data, visibleBars]);

  const overlayMap = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const ov of overlays) {
      const m = new Map<string, number>();
      for (const p of ov.data) m.set(p.time, p.value);
      map.set(ov.id, m);
    }
    return map;
  }, [overlays]);

  const { chartData, yDomain } = useMemo(() => {
    let minY = Infinity;
    let maxY = -Infinity;

    const rows = visibleData.map((d) => {
      if (d.low < minY) minY = d.low;
      if (d.high > maxY) maxY = d.high;

      const row: CandleData & { _bodyBase: number; _bodySize: number; [key: string]: unknown } = {
        ...d,
        _bodyBase: Math.min(d.open, d.close),
        _bodySize: Math.abs(d.close - d.open) || 0.01,
      };

      for (const ov of overlays) {
        const val = overlayMap.get(ov.id)?.get(d.time);
        if (val != null) {
          row[`overlay_${ov.id}`] = val;
          if (val < minY) minY = val;
          if (val > maxY) maxY = val;
        }
      }

      return row;
    });

    for (const line of lines) {
      if (line.price < minY) minY = line.price;
      if (line.price > maxY) maxY = line.price;
    }

    const padding = (maxY - minY) * 0.05;
    return {
      chartData: rows,
      yDomain: [minY - padding, maxY + padding] as [number, number],
    };
  }, [visibleData, overlays, overlayMap, lines]);

  if (data.length === 0) return null;

  const volumeMax = showVolume && !mini
    ? Math.max(...visibleData.map((d) => d.volume ?? 0))
    : 0;

  return (
    <div
      className={cn("overflow-hidden rounded-xl", className)}
      style={{ height }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          margin={mini ? { top: 2, right: 2, left: 2, bottom: 0 } : { top: 4, right: 8, left: 4, bottom: 0 }}
        >
          <CartesianGrid {...CHART_GRID} />

          <XAxis
            dataKey="time"
            {...CHART_AXIS}
            hide={mini}
            interval="preserveStartEnd"
          />

          <YAxis
            yAxisId="price"
            {...CHART_AXIS}
            domain={yDomain}
            hide={mini}
            tickFormatter={(v: number) => v.toFixed(2)}
            width={55}
            allowDataOverflow
          />

          {showVolume && !mini && (
            <YAxis
              yAxisId="volume"
              orientation="right"
              hide
              domain={[0, volumeMax * 6]}
            />
          )}

          {!mini && (
            <Tooltip
              content={<OHLCTooltip />}
              cursor={{ stroke: "var(--text-muted)", strokeDasharray: "3 3", strokeOpacity: 0.5 }}
            />
          )}

          {/* Price lines (entry, stop, target, pivot) */}
          {lines.map((line, i) => (
            <ReferenceLine
              key={`line-${i}`}
              yAxisId="price"
              y={line.price}
              stroke={line.color}
              strokeDasharray={dashMap[line.style ?? "dashed"]}
              strokeWidth={1}
              label={
                mini
                  ? undefined
                  : {
                      value: line.label,
                      position: "right",
                      fill: line.color,
                      fontSize: 10,
                      fontWeight: 600,
                    }
              }
            />
          ))}

          {/* Volume bars */}
          {showVolume && !mini && (
            <Bar
              yAxisId="volume"
              dataKey="volume"
              isAnimationActive={false}
              barSize={Math.max(2, Math.min(8, 600 / visibleData.length - 2))}
            >
              {chartData.map((d, i) => (
                <Cell
                  key={i}
                  fill={d.close >= d.open ? "var(--color-profit)" : "var(--color-loss)"}
                  opacity={0.15}
                />
              ))}
            </Bar>
          )}

          {/* Candlestick bodies rendered as a Bar with custom shape */}
          <Bar
            yAxisId="price"
            dataKey="_bodySize"
            stackId="candle"
            isAnimationActive={false}
            barSize={Math.max(3, Math.min(12, 600 / visibleData.length - 1))}
            shape={
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              ((props: any) => {
                const p = props.payload as CandleRow;
                if (props.yAxis?.scale) {
                  p._yScale = props.yAxis.scale;
                }
                return <CandleShape {...props} />;
              }) as any // eslint-disable-line @typescript-eslint/no-explicit-any
            }
          />

          {/* SMA / overlay lines */}
          {overlays.map((ov) => (
            <Line
              key={ov.id}
              yAxisId="price"
              type="monotone"
              dataKey={`overlay_${ov.id}`}
              stroke={ov.color}
              strokeWidth={ov.lineWidth ?? 1}
              strokeDasharray={dashMap[ov.style ?? "solid"]}
              dot={false}
              connectNulls
              isAnimationActive={false}
              name={ov.title ?? ov.id}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
