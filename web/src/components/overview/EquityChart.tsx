"use client";

import { useId } from "react";
import { Card, CardTitle } from "@/components/ui/Card";
import { usePortfolioHistory } from "@/lib/hooks/use-portfolio-history";
import { cn, formatCurrency as fmtCurrency } from "@/lib/utils";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
} from "recharts";
import { useState } from "react";
import {
  CHART_TOOLTIP,
  CHART_TOOLTIP_LABEL,
  CHART_AXIS,
  CHART_ACTIVE_DOT,
  CHART_MARGIN,
} from "@/lib/chart/recharts-theme";

const PERIODS = [
  { label: "1D", period: "1D", timeframe: "5Min" },
  { label: "1W", period: "1W", timeframe: "15Min" },
  { label: "1M", period: "1M", timeframe: "1D" },
  { label: "3M", period: "3M", timeframe: "1D" },
  { label: "1Y", period: "1A", timeframe: "1D" },
] as const;

function formatPct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function formatShortCurrency(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

interface EquityChartProps {
  winRate?: number | null;
  avgR?: number | null;
  totalTrades?: number | null;
}

export function EquityChart({ winRate, avgR, totalTrades }: EquityChartProps) {
  const [selected, setSelected] = useState(2);
  const { period, timeframe } = PERIODS[selected];
  const gradientId = useId();

  const { data: history, isLoading, error } = usePortfolioHistory({
    period,
    timeframe,
  });

  if (error) {
    return (
      <Card variant="glass" className="p-6">
        <CardTitle className="text-xs mb-4">Portfolio Equity</CardTitle>
        <div className="text-sm text-muted-foreground">
          Failed to load portfolio history
        </div>
      </Card>
    );
  }

  const equity = history?.equity ?? [];
  const pnl = history?.profit_loss ?? [];
  const pnlPct = history?.profit_loss_pct ?? [];
  const timestamps = history?.timestamp ?? [];

  const lastEquity = equity.length > 0 ? equity[equity.length - 1] : 0;
  const totalPnl = pnl.length > 0 ? pnl[pnl.length - 1] : 0;
  const totalPnlPct = pnlPct.length > 0 ? pnlPct[pnlPct.length - 1] * 100 : 0;
  const isPositive = totalPnl >= 0;

  const chartData = equity.map((val, i) => ({
    date:
      timestamps[i] != null
        ? new Date(timestamps[i] * 1000).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })
        : String(i),
    equity: val,
  }));

  return (
    <Card variant="glass" className="p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div>
          <CardTitle className="text-xs">Portfolio Equity</CardTitle>
          <div className="flex items-baseline gap-3 mt-1">
            {isLoading ? (
              <div className="h-8 w-32 rounded bg-muted animate-pulse" />
            ) : (
              <>
                <span className="text-2xl font-bold tabular-nums">
                  {formatShortCurrency(lastEquity)}
                </span>
                <span
                  className={cn(
                    "text-sm font-medium tabular-nums",
                    isPositive ? "text-profit" : "text-loss"
                  )}
                >
                  {formatShortCurrency(totalPnl)} ({formatPct(totalPnlPct)})
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="flex gap-1 rounded-xl bg-muted/40 p-1">
            {PERIODS.map((p, i) => (
              <button
                key={p.label}
                onClick={() => setSelected(i)}
                className={cn(
                  "px-3 py-1 text-xs font-medium rounded-lg transition-all",
                  i === selected
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          {(winRate != null || avgR != null) && (
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground tabular-nums">
              {winRate != null && <span>Win {winRate.toFixed(1)}%</span>}
              {avgR != null && <span>· Avg {avgR.toFixed(1)}R</span>}
              {totalTrades != null && <span>· {totalTrades} trades</span>}
            </div>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-[80px] w-full">
        {isLoading ? (
          <div className="h-full w-full rounded-lg bg-muted/30 animate-pulse" />
        ) : chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No portfolio history data yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={CHART_MARGIN}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={
                      isPositive
                        ? "var(--color-profit)"
                        : "var(--color-loss)"
                    }
                    stopOpacity={0.2}
                  />
                  <stop
                    offset="100%"
                    stopColor={
                      isPositive
                        ? "var(--color-profit)"
                        : "var(--color-loss)"
                    }
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                {...CHART_AXIS}
                interval="preserveStartEnd"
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
                domain={["dataMin", "dataMax"]}
              />
              <RechartsTooltip
                contentStyle={CHART_TOOLTIP}
                labelStyle={CHART_TOOLTIP_LABEL}
                formatter={(value) => [
                  fmtCurrency(Number(value)),
                  "Equity",
                ]}
              />
              <Area
                type="monotone"
                dataKey="equity"
                stroke={
                  isPositive
                    ? "var(--color-profit)"
                    : "var(--color-loss)"
                }
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                activeDot={CHART_ACTIVE_DOT}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
