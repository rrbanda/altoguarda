"use client";

import type { Position } from "@/types/trading";
import { EquityChart } from "./EquityChart";
import { PositionsPanel } from "./PositionsPanel";
import { PositionInsights } from "./PositionInsights";
import { EquityCard } from "./EquityCard";
import { PnlCard } from "./PnlCard";

interface PortfolioTabProps {
  positions: Position[];
  equity: number;
  previousClose: number;
  lastReconciled: string;
  todayPnl: number;
  todayPnlPct: number;
  heatCurrent: number;
  heatMax: number;
  buyingPower?: number;
}

export function PortfolioTab({
  positions,
  equity,
  previousClose,
  lastReconciled,
  todayPnl,
  todayPnlPct,
  heatCurrent,
  heatMax,
  buyingPower,
}: PortfolioTabProps) {
  return (
    <div className="h-full overflow-hidden grid grid-rows-[auto_1fr] gap-0">
      {/* Top: Chart + metrics sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 p-4 pb-0 min-h-0">
        {/* Equity chart — fills available width */}
        <div className="min-h-[200px] max-h-[280px]">
          <EquityChart />
        </div>

        {/* Metrics sidebar */}
        <div className="hidden lg:flex flex-col gap-3 overflow-y-auto">
          <EquityCard
            equity={equity}
            previousClose={previousClose}
            lastReconciled={lastReconciled}
          />
          <PnlCard
            todayPnl={todayPnl}
            todayPnlPct={todayPnlPct}
            dailyLossLimitPct={-2.0}
          />

          {/* Quick stats card */}
          <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-sm p-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Stats
            </p>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-muted-foreground">Positions</p>
                <p className="font-semibold tabular-nums text-sm">{positions.length}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Heat</p>
                <p className="font-semibold tabular-nums text-sm">
                  {heatCurrent.toFixed(1)}%
                </p>
              </div>
              {buyingPower !== undefined && (
                <div className="col-span-2">
                  <p className="text-muted-foreground">Buying Power</p>
                  <p className="font-semibold tabular-nums text-sm">
                    ${buyingPower.toLocaleString("en-US", { minimumFractionDigits: 0 })}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom: AI Insights + Positions table — scrolls independently */}
      <div className="overflow-y-auto p-4 pt-4 min-h-0 space-y-4">
        <PositionInsights
          positions={positions}
          heatCurrent={heatCurrent}
          heatMax={heatMax}
        />
        <PositionsPanel positions={positions} />
      </div>
    </div>
  );
}
