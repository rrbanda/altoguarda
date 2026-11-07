"use client";

import { cn } from "@/lib/utils";
import { Power } from "lucide-react";
import { AskAgentButton } from "@/components/ui/AskAgentButton";
import type { RiskResponse } from "@/lib/hooks/use-risk";

interface Props {
  data: RiskResponse | undefined;
  killSwitchActive: boolean;
  onKillSwitchClick: () => void;
}

const REGIME_DOT: Record<string, string> = {
  RISK_ON: "bg-profit",
  MODERATE: "bg-regime-moderate",
  CAUTIOUS: "bg-regime-cautious",
  OFF: "bg-loss",
};

export function RiskCommandBar({ data, killSwitchActive, onKillSwitchClick }: Props) {
  if (!data) {
    return (
      <div className="risk-command-bar">
        <span className="text-muted-foreground">Loading risk context...</span>
      </div>
    );
  }

  const { summary, regime } = data;
  const heatPct = (summary.heat * 100).toFixed(1);
  const heatLimitPct = (summary.heatLimit * 100).toFixed(1);

  return (
    <div className="risk-command-bar">
      {/* Regime */}
      <div className="flex items-center gap-1.5">
        <span className={cn("h-2 w-2 rounded-full", REGIME_DOT[regime.regime] ?? "bg-muted-foreground")} />
        <span className="font-semibold">{regime.regime.replace("_", " ")}</span>
      </div>

      <div className="risk-command-bar__divider" />

      {/* Market context */}
      <span className="text-muted-foreground">SPY</span>
      <span className={cn("font-bold tabular-nums", regime.spyChange >= 0 ? "text-profit" : "text-loss")}>
        {regime.spyChange >= 0 ? "+" : ""}{regime.spyChange.toFixed(2)}%
      </span>

      <span className="text-muted-foreground hidden sm:inline">VIX</span>
      <span className={cn("font-bold tabular-nums hidden sm:inline",
        regime.vixLevel > 25 ? "text-loss" : regime.vixLevel > 18 ? "text-regime-cautious" : "text-foreground"
      )}>
        {regime.vixLevel.toFixed(1)}
      </span>

      <div className="risk-command-bar__divider hidden sm:block" />

      {/* Heat summary */}
      <div className="ml-auto flex items-center gap-1.5 sm:ml-0">
        <span className="text-muted-foreground text-[10px] uppercase tracking-wider">Heat</span>
        <span className={cn("font-bold tabular-nums",
          summary.heat > summary.heatLimit * 0.8 ? "text-loss" :
          summary.heat > summary.heatLimit * 0.5 ? "text-regime-moderate" : "text-profit"
        )}>
          {heatPct}%
        </span>
        <span className="text-muted-foreground">/ {heatLimitPct}%</span>
      </div>

      <div className="risk-command-bar__divider" />

      {/* Positions */}
      <span className="font-bold tabular-nums">{summary.positionCount}</span>
      <span className="text-muted-foreground text-[10px]">/ {summary.maxPositions} pos</span>

      <AskAgentButton
        prompt="Explain my current risk exposure, circuit breaker status, and market regime. What should I watch?"
        label="Ask Agent"
        className="hidden sm:inline-flex"
      />

      <div className="risk-command-bar__divider" />

      {/* Kill switch */}
      <button
        type="button"
        onClick={onKillSwitchClick}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
          killSwitchActive
            ? "bg-loss/15 text-loss"
            : "text-muted-foreground hover:text-foreground active:scale-[0.98]"
        )}
        title={killSwitchActive ? "Kill switch active" : "Kill switch"}
      >
        <Power className="h-3 w-3" />
        <span className="hidden sm:inline">{killSwitchActive ? "ACTIVE" : "Kill"}</span>
      </button>
    </div>
  );
}
