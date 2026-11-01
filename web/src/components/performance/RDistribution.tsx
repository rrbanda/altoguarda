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
import { Card, CardTitle } from "@/components/ui/Card";

interface RDistributionProps {
  trades: { rMultiple: number }[];
}

export function RDistribution({ trades }: RDistributionProps) {
  if (trades.length === 0) return null;

  // Bucket trades into R-multiple ranges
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
    <Card>
      <CardTitle>R-Multiple Distribution</CardTitle>
      <div className="mt-4 h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
            <XAxis
              dataKey="range"
              tick={{ fontSize: 9, fill: "var(--text-muted)" }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              tick={{ fontSize: 10, fill: "var(--text-muted)" }}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={30}
            />
            <RechartsTooltip
              contentStyle={{
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: "12px",
                fontSize: "12px",
                boxShadow: "var(--shadow-lg)",
              }}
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
      </div>
    </Card>
  );
}
