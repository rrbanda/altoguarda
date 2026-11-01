"use client";

import { cn, formatCurrency, formatPct } from "@/lib/utils";
import { Card, CardTitle } from "@/components/ui/Card";
import { CircuitBreakers } from "@/components/overview/CircuitBreakers";
import { RegimeCard } from "@/components/overview/RegimeCard";
import { Skeleton, CardSkeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useRisk } from "@/lib/hooks/use-risk";
import { usePositions } from "@/lib/hooks/use-positions";
import { useAccount } from "@/lib/hooks/use-account";
import { ShieldAlert } from "lucide-react";
import type { CircuitBreaker, RegimeData, MarketRegime } from "@/types/trading";

interface RiskApiResponse {
  summary: {
    heat: number;
    heatLimit: number;
    dailyPnl: number;
    dailyPnlPct: number;
    drawdownPct: number;
    positionCount: number;
    maxPositions: number;
    largestPosition: string;
  };
  circuitBreakers: {
    name: string;
    status: "OK" | "WARNING" | "TRIGGERED";
    current: number;
    limit: number;
    message?: string;
  }[];
  regime: {
    regime: MarketRegime;
    spyChange: number;
    vixLevel: number;
    updatedAt: string;
    confidence?: number;
  };
  configVersion: string;
}

function mapCircuitBreakers(
  raw: RiskApiResponse["circuitBreakers"]
): CircuitBreaker[] {
  return raw.map((cb) => ({
    name: cb.name,
    label: cb.name,
    currentValue: cb.current,
    threshold: cb.limit,
    unit: "%",
    status: cb.status,
  }));
}

function mapRegime(raw: RiskApiResponse["regime"]): RegimeData {
  return {
    current: raw.regime,
    spyChange: raw.spyChange,
    qqqChange: 0,
    iwmChange: 0,
    vix: raw.vixLevel,
    vixTrend: [],
    breadthAbove200: 0,
    breadthAbove50: 0,
    sectorParticipation: 0,
    totalSectors: 11,
    lastUpdated: raw.updatedAt,
  };
}

function RiskLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-48 mb-2" />
        <Skeleton className="h-4 w-64" />
      </div>
      <CardSkeleton />
      <CardSkeleton />
      <div className="rounded-xl border border-border bg-card p-6">
        <Skeleton className="mb-4 h-5 w-40" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex gap-4 py-3">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
      <CardSkeleton />
      <CardSkeleton />
    </div>
  );
}

export default function RiskPage() {
  const { data: riskData, error: riskError, isLoading: riskLoading } = useRisk() as {
    data: RiskApiResponse | undefined;
    error: Error | undefined;
    isLoading: boolean;
  };
  const { data: positionsData, error: posError, isLoading: posLoading } = usePositions();
  const { data: accountData, error: accError, isLoading: accLoading } = useAccount();

  const isLoading = riskLoading || posLoading || accLoading;
  const error = riskError || posError || accError;

  if (isLoading) return <RiskLoadingSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Risk Monitor</h1>
        <EmptyState
          icon={ShieldAlert}
          title="Failed to load risk data"
          description={error.message || "An error occurred while fetching risk data. Please try again."}
        />
      </div>
    );
  }

  if (!riskData) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Risk Monitor</h1>
        <EmptyState
          icon={ShieldAlert}
          title="No risk data available"
          description="Risk data is not available yet. Make sure the system is running."
        />
      </div>
    );
  }

  const equity = accountData?.equity ?? 0;
  const positions = positionsData?.positions ?? [];
  const circuitBreakers = mapCircuitBreakers(riskData.circuitBreakers);
  const regime = mapRegime(riskData.regime);

  const exposure = positions.map((p) => {
    const marketValue = p.quantity * p.currentPrice;
    const pctOfEquity = equity > 0 ? (marketValue / equity) * 100 : 0;
    return {
      symbol: p.symbol,
      companyName: p.companyName,
      marketValue,
      pctOfEquity,
      sector: "—",
      riskAmount: p.unrealizedPnl < 0 ? Math.abs(p.unrealizedPnl) : 0,
      riskPct: equity > 0 ? (Math.abs(p.unrealizedPnl < 0 ? p.unrealizedPnl : 0) / equity) * 100 : 0,
    };
  });

  const sectors = (() => {
    const sectorMap = new Map<string, number>();
    for (const e of exposure) {
      sectorMap.set(e.sector, (sectorMap.get(e.sector) || 0) + 1);
    }
    const allSectors = ["Technology", "Consumer Discretionary", "Consumer Staples", "Healthcare", "Financials"];
    return allSectors.map((s) => ({
      sector: s,
      count: sectorMap.get(s) || 0,
      pct: positions.length > 0 ? ((sectorMap.get(s) || 0) / positions.length) * 100 : 0,
    }));
  })();

  const totalRisk = exposure.reduce((sum, e) => sum + e.riskAmount, 0);

  const heatMax = riskData.summary.heatLimit;
  const heatCurrent = riskData.summary.heat;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Risk Monitor</h1>
        <p className="text-sm text-muted-foreground">Portfolio risk dashboard</p>
      </div>

      {/* Circuit breakers */}
      {circuitBreakers.length > 0 ? (
        <CircuitBreakers breakers={circuitBreakers} />
      ) : (
        <Card>
          <CardTitle>Circuit Breakers</CardTitle>
          <p className="mt-2 text-sm text-muted-foreground">No circuit breakers configured.</p>
        </Card>
      )}

      {/* Regime */}
      <RegimeCard regime={regime} heatCurrent={heatCurrent} heatMax={heatMax} />

      {/* Position exposure */}
      <Card>
        <CardTitle>Position Exposure</CardTitle>
        {exposure.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No open positions.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  {["Symbol", "Market Value", "% of Equity", "Sector"].map((h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-4 py-2 text-left text-xs font-medium text-muted-foreground"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {exposure.map((e) => (
                  <tr key={e.symbol} className="border-b border-border">
                    <td className="px-4 py-2">
                      <span className="font-bold">{e.symbol}</span>
                      <div className="text-xs text-muted-foreground">{e.companyName}</div>
                    </td>
                    <td className="px-4 py-2 tabular-nums">{formatCurrency(e.marketValue)}</td>
                    <td className="px-4 py-2">
                      <span className={cn(
                        "tabular-nums font-medium",
                        e.pctOfEquity > 30 ? "text-loss" : e.pctOfEquity > 20 ? "text-regime-moderate" : "text-foreground"
                      )}>
                        {e.pctOfEquity.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs text-muted-foreground">{e.sector}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/30">
                  <td className="px-4 py-2 text-xs font-medium text-muted-foreground">Total</td>
                  <td className="px-4 py-2 tabular-nums font-semibold">
                    {formatCurrency(exposure.reduce((s, e) => s + e.marketValue, 0))}
                  </td>
                  <td className="px-4 py-2 tabular-nums font-semibold">
                    {exposure.reduce((s, e) => s + e.pctOfEquity, 0).toFixed(1)}%
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* Sector concentration */}
      <Card>
        <CardTitle>Sector Concentration</CardTitle>
        <div className="mt-3 space-y-3">
          {sectors.map((s) => (
            <div key={s.sector}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{s.sector}</span>
                <span className="tabular-nums text-muted-foreground">
                  {s.count} position{s.count !== 1 ? "s" : ""}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    s.count > 0 ? "bg-accent" : "bg-transparent"
                  )}
                  style={{ width: `${s.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Heat breakdown */}
      {exposure.length > 0 && totalRisk > 0 && (
        <Card>
          <CardTitle>Heat Breakdown — Per-Position Risk</CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Total portfolio risk: {formatCurrency(totalRisk)} ({formatPct(equity > 0 ? (totalRisk / equity) * 100 : 0)})
          </p>
          <div className="mt-4 space-y-4">
            {exposure.map((e) => {
              const riskShare = totalRisk > 0 ? (e.riskAmount / totalRisk) * 100 : 0;
              return (
                <div key={e.symbol}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{e.symbol}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatCurrency(e.riskAmount)} risk
                      </span>
                    </div>
                    <span className="tabular-nums text-xs text-muted-foreground">
                      {e.riskPct.toFixed(2)}% of equity · {riskShare.toFixed(0)}% of heat
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/60">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-700 ease-out animate-progress",
                        riskShare > 50 ? "progress-gradient-loss" : riskShare > 30 ? "bg-regime-moderate" : "progress-gradient-accent"
                      )}
                      style={{ width: `${riskShare}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
