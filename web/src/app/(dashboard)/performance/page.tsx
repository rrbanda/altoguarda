"use client";

import { useMemo } from "react";
import { cn, formatCurrency, formatR, formatPct } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TrendingUp, TrendingDown, Target, Activity, DollarSign, BarChart3 } from "lucide-react";
import { Skeleton, CardSkeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { EquityCurve } from "@/components/performance/EquityCurve";
import { RDistribution } from "@/components/performance/RDistribution";
import { MonthlyReturns } from "@/components/performance/MonthlyReturns";
import { usePerformanceStats, useTradeResults } from "@/lib/hooks/use-performance";
import type { PerformanceStats, TradeResult, SetupType, MarketRegime, ExitReason } from "@/types/trading";

interface ApiPerformanceStats {
  totalTrades: number;
  winRate: number; // 0-1
  avgRMultiple: number;
  profitFactor: number;
  expectancy: number;
  maxConsecutiveLosses: number;
  avgHoldingDays: number;
  bestTrade: number;
  worstTrade: number;
  totalRealizedPnl: number;
  bySetupType?: Record<string, unknown>;
  byMonth?: Record<string, unknown>;
}

interface ApiTradeResult {
  symbol: string;
  setupType: string;
  entryDate: string;
  exitDate: string;
  entryPrice: string;
  exitPrice: string;
  rMultiple: string;
  holdingDays: number;
  exitReason: string;
  regimeAtEntry: string;
}

interface ApiTradesResponse {
  trades: ApiTradeResult[];
}

function mapStats(api: ApiPerformanceStats): PerformanceStats {
  const winRate = api.winRate * 100;
  const winners = Math.round(api.totalTrades * api.winRate);
  const losers = api.totalTrades - winners;
  return {
    totalTrades: api.totalTrades,
    winners,
    losers,
    winRate,
    totalR: api.avgRMultiple * api.totalTrades,
    avgR: api.avgRMultiple,
    medianR: 0,
    profitFactor: api.profitFactor,
    expectancy: api.expectancy,
    sharpeRatio: 0,
    sortinoRatio: 0,
    maxDrawdown: 0,
    maxDrawdownDuration: 0,
    grossProfit: api.totalRealizedPnl > 0 ? api.totalRealizedPnl : 0,
    grossLoss: 0,
    netProfit: api.totalRealizedPnl,
  };
}

function mapTrade(api: ApiTradeResult): TradeResult {
  return {
    symbol: api.symbol,
    setupType: api.setupType as SetupType,
    entryDate: api.entryDate,
    exitDate: api.exitDate,
    entryPrice: parseFloat(api.entryPrice) || 0,
    exitPrice: parseFloat(api.exitPrice) || 0,
    rMultiple: parseFloat(api.rMultiple) || 0,
    holdingDays: api.holdingDays,
    exitReason: api.exitReason as ExitReason,
    regime: api.regimeAtEntry as MarketRegime,
  };
}

function setupBadgeColor(setup: SetupType): string {
  switch (setup) {
    case "VCP": return "bg-accent/10 text-accent";
    case "PULLBACK": return "bg-regime-moderate/10 text-regime-moderate";
    case "BREAKOUT": return "bg-profit/10 text-profit";
    case "PEAD": return "bg-regime-cautious/10 text-regime-cautious";
    default: return "bg-muted text-muted-foreground";
  }
}

function regimeBadgeColor(regime: MarketRegime): string {
  switch (regime) {
    case "RISK_ON": return "bg-profit/10 text-profit";
    case "MODERATE": return "bg-regime-moderate/10 text-regime-moderate";
    case "CAUTIOUS": return "bg-regime-cautious/10 text-regime-cautious";
    case "OFF": return "bg-loss/10 text-loss";
    default: return "bg-muted text-muted-foreground";
  }
}

function exitBadgeColor(reason: ExitReason): string {
  switch (reason) {
    case "TARGET_HIT": return "bg-profit/10 text-profit";
    case "STOP_HIT": return "bg-loss/10 text-loss";
    case "TIME_STOP": return "bg-regime-moderate/10 text-regime-moderate";
    case "THESIS_BROKEN": return "bg-loss/10 text-loss";
    case "EARNINGS_EXIT": return "bg-regime-cautious/10 text-regime-cautious";
    case "REGIME_EXIT": return "bg-regime-cautious/10 text-regime-cautious";
    case "DISCRETIONARY": return "bg-muted text-muted-foreground";
    case "EMERGENCY": return "bg-loss/10 text-loss";
    default: return "bg-muted text-muted-foreground";
  }
}

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

interface StatCardProps {
  label: string;
  value: string;
  context: string;
  icon: React.ReactNode;
  valueColor?: string;
}

function StatCard({ label, value, context, icon, valueColor }: StatCardProps) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className="text-muted-foreground">{icon}</span>
      </div>
      <div className={cn("text-2xl font-bold tabular-nums", valueColor)}>{value}</div>
      <span className="text-xs text-muted-foreground">{context}</span>
    </Card>
  );
}

function PerformanceLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48 mb-2" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card overflow-hidden p-0">
        <div className="border-b border-border px-6 py-4">
          <Skeleton className="h-4 w-40" />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              {Array.from({ length: 8 }).map((_, i) => (
                <th key={i} className="px-4 py-3">
                  <Skeleton className="h-3 w-14" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <TableRowSkeleton key={i} cols={8} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PerformancePage() {
  const { data: statsRaw, error: statsError, isLoading: statsLoading } = usePerformanceStats() as {
    data: ApiPerformanceStats | undefined;
    error: Error | undefined;
    isLoading: boolean;
  };
  const { data: tradesRaw, error: tradesError, isLoading: tradesLoading } = useTradeResults() as {
    data: ApiTradesResponse | undefined;
    error: Error | undefined;
    isLoading: boolean;
  };

  const isLoading = statsLoading || tradesLoading;
  const error = statsError || tradesError;

  if (isLoading) return <PerformanceLoadingSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Performance</h1>
        <EmptyState
          icon={BarChart3}
          title="Failed to load performance data"
          description={error.message || "An error occurred while fetching performance data."}
        />
      </div>
    );
  }

  if (!statsRaw) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Performance</h1>
        <EmptyState
          icon={BarChart3}
          title="Performance awaiting first trade"
          description="After you complete your first trade, you'll see win rate, expectancy, R-multiple distribution, equity curve, and monthly return breakdowns here."
          actionLabel="Start Trading"
          actionHref="/discover"
          mood="waiting"
        />
      </div>
    );
  }

  const stats = mapStats(statsRaw);
  const trades: TradeResult[] = (tradesRaw?.trades ?? []).map(mapTrade);

  const winners = trades.filter((t) => t.rMultiple > 0);
  const losers = trades.filter((t) => t.rMultiple <= 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Performance</h1>
        <p className="text-sm text-muted-foreground">
          {stats.totalTrades} trades tracked
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Win Rate"
          value={`${stats.winRate.toFixed(1)}%`}
          context={`${stats.winners}W / ${stats.losers}L`}
          icon={<Target className="h-4 w-4" />}
          valueColor="text-profit"
        />
        <StatCard
          label="Profit Factor"
          value={stats.profitFactor.toFixed(2)}
          context="Gross profit / gross loss"
          icon={<BarChart3 className="h-4 w-4" />}
          valueColor="text-profit"
        />
        <StatCard
          label="Expectancy"
          value={formatR(stats.expectancy)}
          context="Average expected R per trade"
          icon={<Activity className="h-4 w-4" />}
          valueColor="text-profit"
        />
        <StatCard
          label="Total R"
          value={formatR(stats.totalR)}
          context={`Avg ${formatR(stats.avgR)} · Median ${formatR(stats.medianR)}`}
          icon={<TrendingUp className="h-4 w-4" />}
          valueColor="text-profit"
        />
        <StatCard
          label="Net Profit"
          value={formatCurrency(stats.netProfit)}
          context={stats.sharpeRatio > 0 ? `Sharpe ${stats.sharpeRatio.toFixed(2)} · Sortino ${stats.sortinoRatio.toFixed(2)}` : "Complete more trades for ratios"}
          icon={<DollarSign className="h-4 w-4" />}
          valueColor="text-profit"
        />
        <StatCard
          label="Max Drawdown"
          value={stats.maxDrawdown > 0 ? `-${stats.maxDrawdown}%` : "\u2014"}
          context={stats.maxDrawdownDuration > 0 ? `Duration: ${stats.maxDrawdownDuration} days` : "No drawdown recorded"}
          icon={<TrendingDown className="h-4 w-4" />}
          valueColor="text-loss"
        />
      </div>

      {/* Charts */}
      {stats.totalTrades > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <EquityCurve
            data={trades.map((t, i) => ({
              date: t.exitDate ? new Date(t.exitDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : `Trade ${i + 1}`,
              equity: 100000 + trades.slice(0, i + 1).reduce((sum, tr) => sum + (tr.exitPrice - tr.entryPrice) * 100, 0),
            }))}
          />
          <RDistribution trades={trades} />
        </div>
      )}

      {/* Monthly returns */}
      {stats.totalTrades > 0 && (
        <MonthlyReturns
          data={trades.reduce<Record<string, number>>((acc, t) => {
            if (!t.exitDate) return acc;
            const key = t.exitDate.slice(0, 7); // "YYYY-MM"
            const pct = ((t.exitPrice - t.entryPrice) / t.entryPrice) * 100;
            acc[key] = (acc[key] ?? 0) + pct;
            return acc;
          }, {})}
        />
      )}

      {/* Trade results table */}
      {trades.length === 0 ? (
        <Card className="p-6">
          <p className="text-sm text-muted-foreground text-center">No recent trade results.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-border px-6 py-4">
            <h3 className="text-sm font-medium text-muted-foreground">Recent Trade Results</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  {["Symbol", "Setup", "Entry", "Exit", "R-Multiple", "Exit Reason", "Days", "Regime"].map(
                    (h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {trades.map((t, i) => (
                  <tr key={`${t.symbol}-${i}`} className="border-b border-border transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3 font-bold">{t.symbol}</td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", setupBadgeColor(t.setupType))}>
                        {t.setupType}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="tabular-nums">{formatCurrency(t.entryPrice)}</div>
                      <div className="text-xs text-muted-foreground">{formatShortDate(t.entryDate)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="tabular-nums">{formatCurrency(t.exitPrice)}</div>
                      <div className="text-xs text-muted-foreground">{formatShortDate(t.exitDate)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "tabular-nums font-bold",
                        t.rMultiple > 0 ? "text-profit" : "text-loss"
                      )}>
                        {formatR(t.rMultiple)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", exitBadgeColor(t.exitReason))}>
                        {t.exitReason.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted-foreground">{t.holdingDays}d</td>
                    <td className="px-4 py-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", regimeBadgeColor(t.regime))}>
                        {t.regime.replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary row */}
          <div className="border-t border-border bg-muted/30 px-6 py-4">
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                <span className="text-muted-foreground">Record</span>{" "}
                <span className="font-semibold text-profit">{winners.length}W</span>
                <span className="text-muted-foreground"> / </span>
                <span className="font-semibold text-loss">{losers.length}L</span>
              </div>
              <div>
                <span className="text-muted-foreground">Gross Profit</span>{" "}
                <span className="tabular-nums font-semibold text-profit">{formatCurrency(stats.grossProfit)}</span>
              </div>
              {stats.grossLoss > 0 && (
                <div>
                  <span className="text-muted-foreground">Gross Loss</span>{" "}
                  <span className="tabular-nums font-semibold text-loss">-{formatCurrency(stats.grossLoss)}</span>
                </div>
              )}
              <div>
                <span className="text-muted-foreground">Net</span>{" "}
                <span className="tabular-nums font-semibold text-profit">{formatCurrency(stats.netProfit)}</span>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
