"use client";

import { useId } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import { ChartCard } from "@/components/ui/ChartCard";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_ANIMATION,
  CHART_ACTIVE_DOT,
  CHART_MARGIN,
} from "@/lib/chart/recharts-theme";

interface AlphaTrackerProps {
  data: {
    portfolioReturnPct: number;
    benchmarkReturnPct: number;
    alphaPct: number;
    tradeCount: number;
    series: { date: string; portfolio: number; benchmark: number }[];
  };
}

export function AlphaTracker({ data }: AlphaTrackerProps) {
  const gradientPortfolio = useId();
  const gradientBenchmark = useId();

  if (data.tradeCount === 0) return null;

  const alphaPositive = data.alphaPct >= 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label="Your Portfolio"
          value={data.portfolioReturnPct}
          suffix="%"
        />
        <StatCard
          label="SPY Benchmark"
          value={data.benchmarkReturnPct}
          suffix="%"
        />
        <StatCard
          label="Alpha"
          value={data.alphaPct}
          suffix="%"
          highlight={alphaPositive}
        />
      </div>

      <ChartCard
        title="Portfolio vs Benchmark"
        subtitle={`${data.tradeCount} trades`}
        height="h-[240px]"
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.series} margin={CHART_MARGIN}>
            <defs>
              <linearGradient id={gradientPortfolio} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-profit)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--color-profit)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id={gradientBenchmark} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...CHART_GRID} />
            <XAxis dataKey="date" {...CHART_AXIS} />
            <YAxis
              {...CHART_AXIS}
              tickFormatter={(v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`}
              width={55}
            />
            <RechartsTooltip
              contentStyle={CHART_TOOLTIP}
              labelStyle={CHART_TOOLTIP_LABEL}
              formatter={(value, name) => [
                `${Number(value) > 0 ? "+" : ""}${Number(value).toFixed(2)}%`,
                name === "portfolio" ? "Portfolio" : "SPY",
              ]}
            />
            <Legend
              verticalAlign="top"
              height={28}
              formatter={(value: string) =>
                value === "portfolio" ? "Portfolio" : "SPY"
              }
            />
            <Line
              type="monotone"
              dataKey="portfolio"
              stroke="var(--color-profit)"
              strokeWidth={2}
              dot={false}
              activeDot={CHART_ACTIVE_DOT}
              {...CHART_ANIMATION}
            />
            <Line
              type="monotone"
              dataKey="benchmark"
              stroke="var(--accent)"
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={false}
              activeDot={{ ...CHART_ACTIVE_DOT, r: 4 }}
              {...CHART_ANIMATION}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}

function StatCard({
  label,
  value,
  suffix,
  highlight,
}: {
  label: string;
  value: number;
  suffix: string;
  highlight?: boolean;
}) {
  const positive = value >= 0;
  return (
    <div className="rounded-xl border border-border/50 bg-card p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-1 text-xl font-semibold tabular-nums ${
          highlight
            ? positive
              ? "text-profit"
              : "text-loss"
            : positive
              ? "text-profit"
              : "text-loss"
        }`}
      >
        {positive ? "+" : ""}
        {value.toFixed(2)}
        {suffix}
      </p>
    </div>
  );
}
