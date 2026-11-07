"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import { useId } from "react";
import { ChartCard } from "@/components/ui/ChartCard";
import { formatCurrency } from "@/lib/utils";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_ANIMATION,
  CHART_ACTIVE_DOT,
  CHART_MARGIN,
} from "@/lib/chart/recharts-theme";

interface EquityCurveProps {
  data: { date: string; equity: number }[];
}

export function EquityCurve({ data }: EquityCurveProps) {
  const gradientId = useId();
  if (data.length === 0) return null;

  const start = data[0]?.equity ?? 0;
  const end = data[data.length - 1]?.equity ?? 0;
  const isPositive = end >= start;

  return (
    <ChartCard title="Equity Curve" height="h-[240px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={CHART_MARGIN}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={isPositive ? "var(--color-profit)" : "var(--color-loss)"}
                stopOpacity={0.25}
              />
              <stop
                offset="100%"
                stopColor={isPositive ? "var(--color-profit)" : "var(--color-loss)"}
                stopOpacity={0}
              />
            </linearGradient>
          </defs>
          <CartesianGrid {...CHART_GRID} />
          <XAxis
            dataKey="date"
            {...CHART_AXIS}
          />
          <YAxis
            {...CHART_AXIS}
            tickFormatter={(v: number) => {
              const abs = Math.abs(v);
              const sign = v < 0 ? "-" : "";
              if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(0)}k`;
              return `${sign}$${abs.toFixed(0)}`;
            }}
            width={50}
          />
          <RechartsTooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value) => [formatCurrency(Number(value)), "Cumulative P&L"]}
          />
          <Area
            type="monotone"
            dataKey="equity"
            stroke={isPositive ? "var(--color-profit)" : "var(--color-loss)"}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            activeDot={CHART_ACTIVE_DOT}
            {...CHART_ANIMATION}
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
