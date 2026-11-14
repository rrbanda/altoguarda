"use client";

import { useMarketClock } from "@/lib/hooks/use-market-clock";
import { useAgentStatus } from "@/lib/hooks/use-agent-status";
import { useLatestBriefing } from "@/lib/hooks/use-briefings";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";
import { cn, formatCurrency, formatPct, regimeBgColor } from "@/lib/utils";
import type { MarketRegime } from "@/types/trading";
import { Activity, Bot } from "lucide-react";

interface StatusStripProps {
  equity: number;
  todayPnl: number;
  todayPnlPct: number;
  regime: MarketRegime;
  heatCurrent: number;
  heatMax: number;
  positionCount: number;
  pendingCount: number;
}

export function StatusStrip({
  equity,
  todayPnl,
  todayPnlPct,
  regime,
  heatCurrent,
  heatMax,
  positionCount,
  pendingCount,
}: StatusStripProps) {
  const { data: clock } = useMarketClock();
  const { data: agentStatus } = useAgentStatus();
  const { data: latestBriefing } = useLatestBriefing("MORNING");
  const { data: regimeStrategy } = useRegimeStrategy();

  const isOpen = clock?.is_open ?? false;
  const nextEvent = isOpen ? clock?.next_close : clock?.next_open;
  const nextLabel = isOpen ? "Closes" : "Opens";
  const nextTime = nextEvent
    ? new Date(nextEvent).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : "";

  const pnlIsPositive = todayPnl >= 0;
  const heatPct = heatMax > 0 ? (heatCurrent / heatMax) * 100 : 0;

  return (
    <div className="flex items-center gap-4 px-4 h-11 border-b border-border bg-card/60 backdrop-blur-sm text-xs shrink-0 overflow-x-auto">
      {/* Market status */}
      <div className="flex items-center gap-2 shrink-0">
        <span
          className={cn(
            "h-2 w-2 rounded-full shrink-0",
            isOpen ? "bg-profit animate-pulse" : "bg-muted-foreground"
          )}
        />
        <span className={cn("font-semibold", isOpen ? "text-profit" : "text-muted-foreground")}>
          {isOpen ? "Market Open" : "Closed"}
        </span>
        {nextTime && (
          <span className="text-muted-foreground">
            {nextLabel} {nextTime}
          </span>
        )}
      </div>

      <Separator />

      {/* Equity */}
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-muted-foreground">Equity</span>
        <span className="font-semibold tabular-nums">{formatCurrency(equity)}</span>
      </div>

      <Separator />

      {/* Day P&L */}
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-muted-foreground">Day P&L</span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            pnlIsPositive ? "text-profit" : todayPnl < 0 ? "text-loss" : ""
          )}
        >
          {pnlIsPositive ? "+" : ""}
          {formatCurrency(todayPnl)} ({formatPct(todayPnlPct)})
        </span>
      </div>

      <Separator />

      {/* Strategy + Regime */}
      <div className="flex items-center gap-1.5 shrink-0">
        {regimeStrategy?.strategyName && (
          <span className="font-semibold text-foreground">
            {regimeStrategy.strategyName}
          </span>
        )}
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold",
            regimeBgColor(regime)
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              regime === "RISK_ON"
                ? "bg-regime-on"
                : regime === "MODERATE"
                  ? "bg-regime-moderate"
                  : regime === "CAUTIOUS"
                    ? "bg-regime-cautious"
                    : "bg-regime-off"
            )}
          />
          {regime.replace("_", " ")}
        </span>
      </div>

      <Separator />

      {/* Heat — hidden on small screens */}
      <div className="hidden md:flex items-center gap-1.5 shrink-0">
        <Activity className="h-3 w-3 text-muted-foreground" />
        <span className="text-muted-foreground">Heat</span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            heatPct > 90 ? "text-loss" : heatPct > 70 ? "text-regime-moderate" : ""
          )}
        >
          {heatCurrent.toFixed(1)}% / {heatMax.toFixed(1)}%
        </span>
      </div>

      <Separator />

      {/* Agent status — hidden on small screens */}
      <div className="hidden lg:flex items-center gap-1.5 shrink-0">
        <Bot className="h-3 w-3 text-muted-foreground" />
        <span
          className={cn(
            "h-2 w-2 rounded-full shrink-0",
            agentStatus?.online
              ? "bg-profit animate-pulse"
              : "bg-muted-foreground"
          )}
        />
        <span className={cn(
          "text-[10px] font-medium",
          agentStatus?.online ? "text-profit" : "text-muted-foreground"
        )}>
          {agentStatus?.online
            ? agentStatus.overall === "degraded"
              ? "Degraded"
              : "Online"
            : "Offline"}
        </span>
        {latestBriefing?.briefing?.generatedAt && (
          <span className="text-muted-foreground text-[10px]">
            · Last:{" "}
            {new Date(latestBriefing.briefing.generatedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
          </span>
        )}
      </div>

      {/* Spacer + summary badges */}
      <div className="flex-1" />

      {positionCount > 0 && (
        <span className="inline-flex items-center gap-1 rounded-md bg-profit/10 px-2 py-0.5 text-[10px] font-semibold text-profit shrink-0">
          {positionCount} pos
        </span>
      )}
      {pendingCount > 0 && (
        <span className="inline-flex items-center gap-1 rounded-md bg-regime-moderate/10 px-2 py-0.5 text-[10px] font-semibold text-regime-moderate animate-soft-pulse shrink-0">
          {pendingCount} pending
        </span>
      )}
    </div>
  );
}

function Separator() {
  return <div className="h-4 w-px bg-border shrink-0" />;
}
