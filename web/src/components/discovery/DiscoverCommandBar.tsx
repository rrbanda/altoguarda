"use client";

import { Loader2, Radar } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RegimeData } from "@/lib/hooks/use-market-regime";

interface Props {
  regime: RegimeData | null;
  counts: Record<string, number>;
  refreshing: boolean;
  onRefresh: () => void;
}

const REGIME_DOT: Record<string, string> = {
  RISK_ON: "bg-profit",
  MODERATE: "bg-regime-moderate",
  CAUTIOUS: "bg-regime-cautious",
  OFF: "bg-loss",
};

export function DiscoverCommandBar({ regime, counts, refreshing, onRefresh }: Props) {
  return (
    <div className="discover-command-bar">
      {/* Regime */}
      {regime ? (
        <>
          <div className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", REGIME_DOT[regime.regime] ?? "bg-muted-foreground")} />
            <span className="font-semibold">{regime.regime.replace("_", " ")}</span>
          </div>

          <div className="discover-command-bar__divider" />

          <span className="text-muted-foreground">SPY</span>
          <span className={cn("font-bold tabular-nums", regime.spyChange >= 0 ? "text-profit" : "text-loss")}>
            {regime.spyChange >= 0 ? "+" : ""}{regime.spyChange.toFixed(2)}%
          </span>

          <span className="text-muted-foreground hidden sm:inline">QQQ</span>
          <span className={cn("font-bold tabular-nums hidden sm:inline", regime.qqqChange >= 0 ? "text-profit" : "text-loss")}>
            {regime.qqqChange >= 0 ? "+" : ""}{regime.qqqChange.toFixed(2)}%
          </span>

          <span className="text-muted-foreground hidden md:inline">VIX</span>
          <span className={cn("font-bold tabular-nums hidden md:inline",
            regime.vix > 25 ? "text-loss" : regime.vix > 18 ? "text-regime-cautious" : "text-foreground"
          )}>
            {regime.vix.toFixed(1)}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground">Loading market context...</span>
      )}

      <div className="discover-command-bar__divider hidden sm:block" />

      {/* Pipeline mini-counts */}
      <div className="ml-auto flex items-center gap-2 sm:ml-0">
        <span className="font-bold tabular-nums text-profit">{counts.ACTIONABLE ?? 0}</span>
        <span className="text-muted-foreground text-[10px]">A</span>
        <span className="text-muted-foreground/50">·</span>
        <span className="font-bold tabular-nums">{counts.ON_DECK ?? 0}</span>
        <span className="text-muted-foreground text-[10px]">D</span>
        <span className="text-muted-foreground/50">·</span>
        <span className="font-bold tabular-nums text-muted-foreground">{counts.WATCHLIST ?? 0}</span>
        <span className="text-muted-foreground text-[10px]">Q</span>
      </div>

      <div className="discover-command-bar__divider" />

      {/* Scan button */}
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all",
          refreshing
            ? "cursor-not-allowed text-muted-foreground opacity-60"
            : "text-muted-foreground hover:text-foreground active:scale-[0.98]"
        )}
      >
        {refreshing ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <Radar className="h-3 w-3" />
        )}
        {refreshing ? "Scanning" : "Scan"}
      </button>
    </div>
  );
}
