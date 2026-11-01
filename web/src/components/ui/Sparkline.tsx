"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";

interface SparklineProps {
  data: number[];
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
  color = "accent",
  height = 32,
  className,
}: SparklineProps) {
  const chartData = data.map((value, index) => ({ index, value }));
  const colors = colorMap[color];
  const gradientId = `sparkline-${color}-${Math.random().toString(36).slice(2, 8)}`;

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.fill} stopOpacity={0.3} />
              <stop offset="100%" stopColor={colors.fill} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={colors.stroke}
            strokeWidth={1.5}
            fill={`url(#${gradientId})`}
            isAnimationActive={true}
            animationDuration={800}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
