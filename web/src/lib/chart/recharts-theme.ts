import type { CSSProperties } from "react";

export const CHART_TOOLTIP: CSSProperties = {
  background: "var(--bg-card)",
  border: "1px solid var(--border)",
  borderRadius: "12px",
  fontSize: "12px",
  boxShadow: "var(--shadow-lg)",
  backdropFilter: "blur(12px)",
  padding: "8px 12px",
};

export const CHART_TOOLTIP_LABEL: CSSProperties = {
  color: "var(--text-muted)",
  fontSize: "11px",
  marginBottom: "2px",
};

export const CHART_GRID = {
  strokeDasharray: "3 3",
  stroke: "var(--border)",
} as const;

export const CHART_AXIS = {
  tick: { fontSize: 10, fill: "var(--text-muted)" } as Record<string, unknown>,
  tickLine: false as const,
  axisLine: false as const,
};

export const CHART_XAXIS = {
  ...CHART_AXIS,
  interval: "preserveStartEnd" as const,
};

export const CHART_YAXIS = {
  ...CHART_AXIS,
  width: 45,
};

export const CHART_ANIMATION = {
  isAnimationActive: true,
  animationDuration: 800,
  animationEasing: "ease-out" as const,
};

export const CHART_ACTIVE_DOT = {
  r: 5,
  strokeWidth: 2,
  stroke: "var(--bg-card)",
  filter: "drop-shadow(0 0 4px currentColor)",
};

export const CHART_COLORS = {
  profit: "var(--color-profit)",
  profitRaw: "var(--color-profit-raw)",
  loss: "var(--color-loss)",
  lossRaw: "var(--color-loss-raw)",
  accent: "var(--accent)",
  moderate: "var(--color-moderate)",
  neutral: "var(--text-muted)",
};

export function profitLossColor(value: number): string {
  if (value > 0) return CHART_COLORS.profitRaw;
  if (value < 0) return CHART_COLORS.lossRaw;
  return CHART_COLORS.neutral;
}

export const CHART_MARGIN = { top: 4, right: 4, left: 4, bottom: 0 };
