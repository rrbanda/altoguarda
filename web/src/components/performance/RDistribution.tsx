"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
  ReferenceLine,
} from "recharts";
import { ChartCard } from "@/components/ui/ChartCard";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_GRID,
  CHART_AXIS,
  CHART_MARGIN,
} from "@/lib/chart/recharts-theme";

interface RDistributionProps {
  trades: { rMultiple: number }[];
}

export function RDistribution({ trades }: RDistributionProps) {
  if (trades.length === 0) return null;

  const buckets = new Map<string, { range: string; count: number; isPositive: boolean }>();
  const ranges = [
    { label: "< -2R", min: -Infinity, max: -2, isPositive: false },
    { label: "-2R to -1R", min: -2, max: -1, isPositive: false },
    { label: "-1R to 0R", min: -1, max: 0, isPositive: false },
    { label: "0R to 1R", min: 0, max: 1, isPositive: true },
    { label: "1R to 2R", min: 1, max: 2, isPositive: true },
    { label: "2R to 3R", min: 2, max: 3, isPositive: true },
    { label: "> 3R", min: 3, max: Infinity, isPositive: true },
  ];

  for (const range of ranges) {
    buckets.set(range.label, { range: range.label, count: 0, isPositive: range.isPositive });
  }

  for (const trade of trades) {
    for (const range of ranges) {
      if (trade.rMultiple >= range.min && trade.rMultiple < range.max) {
        const bucket = buckets.get(range.label)!;
        bucket.count++;
        break;
      }
    }
  }

  const data = Array.from(buckets.values());

  return (
    <ChartCard title="R-Multiple Distribution" height="h-[200px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={CHART_MARGIN}>
          <CartesianGrid {...CHART_GRID} vertical={false} />
          <XAxis
            dataKey="range"
            {...CHART_AXIS}
            tick={{ fontSize: 9, fill: "var(--text-muted)" }}
          />
          <YAxis
            {...CHART_AXIS}
            allowDecimals={false}
            width={30}
          />
          <RechartsTooltip
            contentStyle={CHART_TOOLTIP}
            labelStyle={CHART_TOOLTIP_LABEL}
            formatter={(value) => [`${value} trades`, "Count"]}
          />
          <ReferenceLine x="0R to 1R" stroke="var(--border)" strokeDasharray="3 3" />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={40}>
            {data.map((entry, idx) => (
              <Cell
                key={idx}
                fill={entry.isPositive ? "var(--color-profit)" : "var(--color-loss)"}
                opacity={0.8}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
