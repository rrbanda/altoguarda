"use client";

import { Zap, TrendingUp, Shield } from "lucide-react";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

const ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield };

const REGIME_COLORS: Record<string, string> = {
  RISK_ON: "border-emerald-500/30 bg-emerald-500/5 text-emerald-400",
  MODERATE: "border-blue-500/30 bg-blue-500/5 text-blue-400",
  CAUTIOUS: "border-amber-500/30 bg-amber-500/5 text-amber-400",
  OFF: "border-red-500/30 bg-red-500/5 text-red-400",
};

export function StrategyCard() {
  const { data, isLoading } = useRegimeStrategy();
  if (isLoading) return null;
  if (!data?.strategyName) {
    return (
      <div className="rounded-lg border border-border/50 bg-card p-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium text-muted-foreground">
            No strategy configured
          </span>
        </div>
      </div>
    );
  }

  const Icon = ICONS[data.strategyIcon ?? ""] ?? TrendingUp;
  const regimeColor = REGIME_COLORS[data.regime] ?? REGIME_COLORS.MODERATE;

  return (
    <div className="rounded-lg border border-border/50 bg-card p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="h-4 w-4 text-accent" />
        <span className="text-sm font-medium">{data.strategyName}</span>
        <span className="text-xs text-muted-foreground">{data.strategyTagline}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {data.preferredSetupTypes.map((s) => (
          <span
            key={s}
            className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-accent/10 text-accent"
          >
            {s}
          </span>
        ))}
      </div>
      {data.regimeGuidance && (
        <div className={`rounded-md border px-3 py-2 text-xs ${regimeColor}`}>
          {data.regimeGuidance}
        </div>
      )}
    </div>
  );
}
