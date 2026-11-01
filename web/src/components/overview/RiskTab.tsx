"use client";

import type { CircuitBreaker, RegimeData, Alert } from "@/types/trading";
import { CircuitBreakers } from "./CircuitBreakers";
import { AlertFeed } from "./AlertFeed";
import { RegimeCard } from "./RegimeCard";
import { Card, CardTitle } from "@/components/ui/Card";
import { formatCurrency } from "@/lib/utils";

interface RiskTabProps {
  circuitBreakers: CircuitBreaker[];
  alerts: Alert[];
  regime: RegimeData;
  heatCurrent: number;
  heatMax: number;
  equity: number;
  buyingPower?: number;
}

export function RiskTab({
  circuitBreakers,
  alerts,
  regime,
  heatCurrent,
  heatMax,
  equity,
  buyingPower,
}: RiskTabProps) {
  const triggeredCount = circuitBreakers.filter(
    (b) => b.status === "TRIGGERED"
  ).length;

  return (
    <div className="h-full overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
      {/* Left: Circuit breakers + alerts */}
      <div className="flex flex-col gap-4 overflow-y-auto min-h-0">
        {triggeredCount > 0 && (
          <div className="rounded-2xl border border-loss/30 bg-loss/[0.04] px-4 py-3 text-sm font-semibold text-loss animate-soft-pulse">
            ⚠ {triggeredCount} circuit breaker{triggeredCount !== 1 ? "s" : ""}{" "}
            TRIGGERED — new entries may be blocked
          </div>
        )}
        <CircuitBreakers breakers={circuitBreakers} />
        <div className="flex-1 min-h-0 overflow-y-auto">
          <AlertFeed alerts={alerts} maxItems={20} />
        </div>
      </div>

      {/* Right: Regime detail + risk summary */}
      <div className="flex flex-col gap-4 overflow-y-auto min-h-0">
        <RegimeCard
          regime={regime}
          heatCurrent={heatCurrent}
          heatMax={heatMax}
        />

        {/* Portfolio risk summary */}
        <Card variant="glass">
          <CardTitle>Portfolio Risk</CardTitle>
          <div className="mt-3 space-y-4">
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-muted-foreground">Total Equity</p>
                <p className="text-sm font-semibold tabular-nums">
                  {formatCurrency(equity)}
                </p>
              </div>
              {buyingPower !== undefined && (
                <div>
                  <p className="text-muted-foreground">Buying Power</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatCurrency(buyingPower)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-muted-foreground">Portfolio Heat</p>
                <p className="text-sm font-semibold tabular-nums">
                  {heatCurrent.toFixed(1)}% / {heatMax.toFixed(1)}% max
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Regime</p>
                <p className="text-sm font-semibold">
                  {regime.current.replace("_", " ")}
                </p>
              </div>
            </div>

            {/* Heat usage bar */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="font-medium">Portfolio Heat Usage</span>
                <span className="tabular-nums">
                  {heatCurrent.toFixed(1)}% / {heatMax.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
                <div
                  className={
                    heatCurrent / heatMax > 0.9
                      ? "h-full rounded-full progress-gradient-loss transition-all duration-700 ease-out"
                      : heatCurrent / heatMax > 0.7
                        ? "h-full rounded-full bg-regime-moderate transition-all duration-700 ease-out"
                        : "h-full rounded-full progress-gradient-profit transition-all duration-700 ease-out"
                  }
                  style={{
                    width: `${Math.min((heatCurrent / heatMax) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* VIX */}
            {regime.vix > 0 && (
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-muted-foreground">VIX</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {regime.vix.toFixed(1)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">SPY Change</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {regime.spyChange >= 0 ? "+" : ""}
                    {regime.spyChange.toFixed(2)}%
                  </p>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
