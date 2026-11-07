"use client";

import { Card, CardTitle, CardValue } from "@/components/ui/Card";
import { cn, formatCurrency, pnlColor, formatR } from "@/lib/utils";
import { Wallet, TrendingUp, Activity, Target, BarChart3 } from "lucide-react";
import { HeatGauge } from "@/components/ui/HeatGauge";

interface HeroMetricsProps {
  equity: number;
  todayPnl: number;
  todayPnlPct: number;
  heatCurrent: number;
  heatMax: number;
  winRate: number | null;
  avgR: number | null;
  totalTrades: number | null;
}

export function HeroMetrics({
  equity,
  todayPnl,
  todayPnlPct,
  heatCurrent,
  heatMax,
  winRate,
  avgR,
  totalTrades,
}: HeroMetricsProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 stagger-children">
      {/* Equity */}
      <Card variant="glass" className="p-4" noHover>
        <CardTitle>
          <Wallet className="h-3.5 w-3.5" />
          Equity
        </CardTitle>
        <CardValue>{formatCurrency(equity)}</CardValue>
      </Card>

      {/* Day P&L */}
      <Card variant="glass" className="p-4" noHover>
        <CardTitle>
          <TrendingUp className="h-3.5 w-3.5" />
          Day P&L
        </CardTitle>
        <CardValue className={pnlColor(todayPnl)}>
          {todayPnl >= 0 ? "+" : ""}
          {formatCurrency(todayPnl)}
        </CardValue>
        <p className={cn("mt-1 text-xs font-medium tabular-nums", pnlColor(todayPnlPct))}>
          {todayPnlPct >= 0 ? "+" : ""}
          {todayPnlPct.toFixed(2)}%
        </p>
      </Card>

      {/* Portfolio Heat */}
      <Card variant="glass" className="p-4" noHover>
        <CardTitle>
          <Activity className="h-3.5 w-3.5" />
          Portfolio Heat
        </CardTitle>
        <div className="mt-2 flex justify-center">
          <HeatGauge current={heatCurrent} max={heatMax} />
        </div>
      </Card>

      {/* Win Rate */}
      <Card variant="glass" className="p-4" noHover>
        <CardTitle>
          <Target className="h-3.5 w-3.5" />
          Win Rate
        </CardTitle>
        <CardValue>
          {winRate != null ? `${winRate.toFixed(0)}%` : "—"}
        </CardValue>
        <p className="mt-1 text-[10px] text-muted-foreground">
          {totalTrades != null && totalTrades > 0
            ? `of ${totalTrades} trades`
            : "No trades yet"}
        </p>
      </Card>

      {/* Avg R-Multiple */}
      <Card
        variant="glass"
        className="p-4 col-span-2 sm:col-span-1"
        noHover
      >
        <CardTitle>
          <BarChart3 className="h-3.5 w-3.5" />
          Avg R-Multiple
        </CardTitle>
        <CardValue className={avgR != null ? pnlColor(avgR) : ""}>
          {avgR != null ? formatR(avgR) : "—"}
        </CardValue>
      </Card>
    </div>
  );
}
