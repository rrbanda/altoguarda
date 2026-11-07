"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ReferenceLine,
  YAxis,
} from "recharts";

interface SparklineProps {
  data: number[];
  /** Optional pivot / entry level drawn as a dashed reference */
  pivot?: number | null;
  color?: "profit" | "loss" | "accent" | "neutral";
  height?: number;
  className?: string;
}

const colorMap = {
  profit: { stroke: "var(--color-profit)", fill: "var(--color-profit)" },
  loss: { stroke: "var(--color-loss)", fill: "var(--color-loss)" },
  accent: { stroke: "var(--accent)", fill: "var(--accent)" },
  neutral: { stroke: "var(--text-muted)", fill: "var(--text-muted)" },
};

export function Sparkline({
  data,
  pivot,
  color = "accent",
  height = 32,
  className,
}: SparklineProps) {
  const chartData = data.map((value, index) => ({ index, value }));
  const colors = colorMap[color];
  // Stable id — Math.random() each render remounts the gradient and flashes
  const gradientId = `sparkline-${color}`;

  const hasPivot =
    pivot != null && Number.isFinite(pivot) && data.length >= 2;

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.fill} stopOpacity={0.35} />
              <stop offset="80%" stopColor={colors.fill} stopOpacity={0.05} />
              <stop offset="100%" stopColor={colors.fill} stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* Hide axis; needed so ReferenceLine maps to price domain */}
          <YAxis hide domain={["dataMin", "dataMax"]} />
          {hasPivot && (
            <ReferenceLine
              y={pivot!}
              stroke="var(--accent)"
              strokeDasharray="2 2"
              strokeOpacity={0.7}
              strokeWidth={1}
            />
          )}
          <Area
            type="monotone"
            dataKey="value"
            stroke={colors.stroke}
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
