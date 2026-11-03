"use client";

import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RegimeData } from "@/lib/hooks/use-market-regime";

interface MarketContextBarProps {
  regime: RegimeData | null;
}

export function MarketContextBar({ regime }: MarketContextBarProps) {
  if (!regime) {
    return (
      <div className="flex h-10 items-center gap-4 rounded-xl border border-border/50 bg-card/50 px-4 text-xs text-muted-foreground">
        Loading market context…
      </div>
    );
  }

  const regimeDot = {
    RISK_ON: "bg-profit",
    MODERATE: "bg-regime-moderate",
    CAUTIOUS: "bg-regime-cautious",
    OFF: "bg-loss",
  }[regime.regime] ?? "bg-muted-foreground";

  return (
    <div className="flex items-center gap-4 rounded-xl border border-border/50 bg-card/50 px-4 py-2 text-xs">
      {/* Regime badge */}
      <div className="flex items-center gap-1.5">
        <span className={cn("h-2 w-2 rounded-full", regimeDot)} />
        <span className="font-semibold">{regime.regime.replace("_", " ")}</span>
      </div>

      <div className="h-3 w-px bg-border" />

      {/* Index performance */}
      <span className="text-muted-foreground">SPY</span>
      <span className={cn("font-bold tabular-nums", regime.spyChange >= 0 ? "text-profit" : "text-loss")}>
        {regime.spyChange >= 0 ? "+" : ""}{regime.spyChange.toFixed(2)}%
      </span>

      <span className="text-muted-foreground">QQQ</span>
      <span className={cn("font-bold tabular-nums", regime.qqqChange >= 0 ? "text-profit" : "text-loss")}>
        {regime.qqqChange >= 0 ? "+" : ""}{regime.qqqChange.toFixed(2)}%
      </span>

      <div className="h-3 w-px bg-border" />

      <span className="text-muted-foreground">VIX</span>
      <span className={cn("font-bold tabular-nums",
        regime.vix > 25 ? "text-loss" : regime.vix > 18 ? "text-regime-cautious" : "text-foreground"
      )}>
        {regime.vix.toFixed(1)}
      </span>

      <div className="h-3 w-px bg-border hidden sm:block" />

      <span className="text-muted-foreground hidden sm:inline">&gt;200MA</span>
      <span className={cn("font-bold tabular-nums hidden sm:inline",
        regime.breadthAbove200 >= 60 ? "text-profit" : regime.breadthAbove200 >= 40 ? "text-regime-moderate" : "text-loss"
      )}>
        {regime.breadthAbove200}%
      </span>

      {regime.source === "fallback" && (
        <>
          <div className="h-3 w-px bg-border hidden md:block" />
          <span className="hidden md:inline text-[10px] uppercase tracking-wide text-muted-foreground/70">
            broker tape
          </span>
        </>
      )}
    </div>
  );
}
