"use client";

import { useState } from "react";
import { Card, CardTitle } from "@/components/ui/Card";
import { usePortfolioHistory } from "@/lib/hooks/use-portfolio-history";
import { cn } from "@/lib/utils";

const PERIODS = [
  { label: "1D", period: "1D", timeframe: "5Min" },
  { label: "1W", period: "1W", timeframe: "15Min" },
  { label: "1M", period: "1M", timeframe: "1D" },
  { label: "3M", period: "3M", timeframe: "1D" },
  { label: "1Y", period: "1A", timeframe: "1D" },
] as const;

function formatCurrency(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

function formatPct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

export function EquityChart() {
  const [selected, setSelected] = useState(2); // default to 1M
  const { period, timeframe } = PERIODS[selected];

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

  // Simple sparkline using SVG
  const maxEq = Math.max(...equity, 1);
  const minEq = Math.min(...equity, 0);
  const range = maxEq - minEq || 1;
  const chartWidth = 600;
  const chartHeight = 120;

  const points = equity
    .map((val, i) => {
      const x = equity.length > 1 ? (i / (equity.length - 1)) * chartWidth : chartWidth / 2;
      const y = chartHeight - ((val - minEq) / range) * chartHeight;
      return `${x},${y}`;
    })
    .join(" ");

  // Area fill (polyline + close bottom)
  const areaPoints = equity.length > 0
    ? `0,${chartHeight} ${points} ${chartWidth},${chartHeight}`
    : "";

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
                  {formatCurrency(lastEquity)}
                </span>
                <span
                  className={cn(
                    "text-sm font-medium tabular-nums",
                    isPositive ? "text-gain" : "text-loss"
                  )}
                >
                  {formatCurrency(totalPnl)} ({formatPct(totalPnlPct)})
                </span>
              </>
            )}
          </div>
        </div>

        {/* Period selector */}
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
      </div>

      {/* Chart */}
      <div className="relative flex-1 min-h-[80px] w-full">
        {isLoading ? (
          <div className="h-full w-full rounded-lg bg-muted/30 animate-pulse" />
        ) : equity.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No portfolio history data yet
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            preserveAspectRatio="none"
            className="h-full w-full"
          >
            {/* Area fill */}
            <polygon
              points={areaPoints}
              fill={isPositive ? "hsl(var(--gain))" : "hsl(var(--loss))"}
              fillOpacity="0.08"
            />
            {/* Line */}
            <polyline
              points={points}
              fill="none"
              stroke={isPositive ? "hsl(var(--gain))" : "hsl(var(--loss))"}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
      </div>

      {/* Time labels */}
      {timestamps.length > 0 && (
        <div className="flex justify-between mt-2 text-[10px] text-muted-foreground">
          <span>
            {new Date(timestamps[0] * 1000).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
          <span>
            {new Date(
              timestamps[timestamps.length - 1] * 1000
            ).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
        </div>
      )}
    </Card>
  );
}
