"use client";

import { useId, memo } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_ANIMATION,
  CHART_MARGIN,
  CHART_ACTIVE_DOT,
} from "@/lib/chart/recharts-theme";
import { formatCurrency } from "@/lib/utils";
import type { RiskSnapshot } from "@/lib/hooks/use-risk";

interface Props {
  snapshots: RiskSnapshot[];
  height?: number;
}

interface DailyPoint {
  date: string;
  equity: number;
  drawdown: number;
}

export const EquityCurveChart = memo(function EquityCurveChart({
  snapshots,
  height = 220,
}: Props) {
  const gradientId = useId();

  if (snapshots.length === 0) {
    return (
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-muted)",
          fontSize: "0.8125rem",
        }}
      >
        Equity curve populates as risk snapshots are captured during market
        hours.
      </div>
    );
  }

  const byDay = new Map<string, RiskSnapshot>();
  for (const s of snapshots) {
    const day = s.capturedAt.slice(0, 10);
    byDay.set(day, s);
  }

  const data: DailyPoint[] = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, s]) => ({
      date: day,
      equity: parseFloat(s.equity),
      drawdown: parseFloat(s.drawdownPct) * 100,
    }));

  return (
    <div style={{ height, overflow: "hidden", borderRadius: "0.5rem" }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-profit)"
                stopOpacity={0.2}
              />
              <stop
                offset="100%"
                stopColor="var(--color-profit)"
                stopOpacity={0}
              />
            </linearGradient>
          </defs>
          <CartesianGrid {...CHART_GRID} />
          <XAxis dataKey="date" {...CHART_AXIS} />
          <YAxis
            yAxisId="equity"
            {...CHART_AXIS}
            tickFormatter={(v: number) => formatCurrency(v)}
            width={60}
          />
          <YAxis
            yAxisId="dd"
            orientation="right"
            {...CHART_AXIS}
            tickFormatter={(v: number) => `${v.toFixed(1)}%`}
            width={45}
            domain={["dataMin", 0]}
          />
          <Tooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value, name) => {
              const v = Number(value);
              if (name === "equity")
                return [formatCurrency(v), "Equity"];
              return [`${v.toFixed(2)}%`, "Drawdown"];
            }}
          />
          <ReferenceLine
            yAxisId="dd"
            y={0}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <Area
            yAxisId="equity"
            type="monotone"
            dataKey="equity"
            stroke="var(--color-profit)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={CHART_ACTIVE_DOT}
            {...CHART_ANIMATION}
          />
          <Line
            yAxisId="dd"
            type="monotone"
            dataKey="drawdown"
            stroke="var(--color-loss)"
            strokeWidth={1}
            dot={false}
            {...CHART_ANIMATION}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
