"use client";

import { ChevronDown, ChevronUp, Zap, TrendingUp, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

const STRATEGY_ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield };

const REGIME_DOT: Record<string, string> = {
  RISK_ON: "bg-profit",
  MODERATE: "bg-regime-moderate",
  CAUTIOUS: "bg-regime-cautious",
  OFF: "bg-loss",
};

const SETUP_COLORS: Record<string, string> = {
  VCP: "bg-accent/10 text-accent",
  BREAKOUT: "bg-profit/10 text-profit",
  PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
};

interface Props {
  switchOpen: boolean;
  onToggleSwitch: () => void;
}

export function StrategyHeader({ switchOpen, onToggleSwitch }: Props) {
  const { data, isLoading } = useRegimeStrategy();

  if (isLoading) return null;

  const hasStrategy = !!data?.strategyName;
  const Icon = STRATEGY_ICONS[data?.strategyIcon ?? ""] ?? TrendingUp;
  const dot = data?.regime ? (REGIME_DOT[data.regime] ?? REGIME_DOT.MODERATE) : "bg-muted-foreground";
  const Chevron = switchOpen ? ChevronUp : ChevronDown;

  return (
    <div className="discover-strategy-header">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={cn(
          "flex items-center justify-center h-7 w-7 rounded-lg",
          hasStrategy ? "bg-accent/10" : "bg-muted/40",
        )}>
          <Icon className={cn("h-3.5 w-3.5", hasStrategy ? "text-accent" : "text-muted-foreground")} />
        </div>
        <div className="min-w-0">
          {hasStrategy ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold tracking-tight">{data!.strategyName}</span>
                <span className={cn("h-2 w-2 rounded-full shrink-0", dot)} />
              </div>
              <p className="text-[10px] text-muted-foreground truncate">{data!.strategyTagline}</p>
            </>
          ) : (
            <>
              <span className="text-sm font-semibold tracking-tight text-muted-foreground">No strategy selected</span>
              <p className="text-[10px] text-muted-foreground">Pick a playbook to focus your pipeline</p>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 ml-auto">
        {hasStrategy && (
          <div className="hidden sm:flex items-center gap-1.5">
            {data!.preferredSetupTypes.map((setup) => (
              <span
                key={setup}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                  SETUP_COLORS[setup] ?? "bg-muted text-muted-foreground",
                )}
              >
                {setup}
              </span>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleSwitch}
          className={cn(
            "flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all",
            switchOpen
              ? "bg-accent/10 text-accent"
              : hasStrategy
                ? "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                : "bg-accent text-accent-foreground hover:bg-accent/90",
          )}
        >
          {hasStrategy ? "Switch" : "Select Strategy"}
          <Chevron className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
