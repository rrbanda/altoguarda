"use client";

import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/Progress";
import type { RegimeData } from "@/lib/hooks/use-market-regime";

interface MarketHealthStripProps {
  regime: RegimeData | null;
}

export function MarketHealthStrip({ regime }: MarketHealthStripProps) {
  if (!regime) return null;

  return (
    <div className="rounded-xl border border-border/50 bg-card/50 px-4 py-3">
      <div className="flex items-center gap-6 flex-wrap">
        {/* Breadth > 200 MA */}
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">&gt;200MA</span>
          <div className="flex-1">
            <Progress
              value={regime.breadthAbove200}
              className="h-1.5"
              indicatorClassName={cn(
                regime.breadthAbove200 >= 60 ? "bg-profit" :
                regime.breadthAbove200 >= 40 ? "bg-regime-moderate" : "bg-loss"
              )}
            />
          </div>
          <span className={cn(
            "text-xs font-bold tabular-nums",
            regime.breadthAbove200 >= 60 ? "text-profit" :
            regime.breadthAbove200 >= 40 ? "text-regime-moderate" : "text-loss"
          )}>
            {regime.breadthAbove200}%
          </span>
        </div>

        {/* Breadth > 50 MA */}
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">&gt;50MA</span>
          <div className="flex-1">
            <Progress
              value={regime.breadthAbove50}
              className="h-1.5"
              indicatorClassName={cn(
                regime.breadthAbove50 >= 60 ? "bg-profit" :
                regime.breadthAbove50 >= 40 ? "bg-regime-moderate" : "bg-loss"
              )}
            />
          </div>
          <span className={cn(
            "text-xs font-bold tabular-nums",
            regime.breadthAbove50 >= 60 ? "text-profit" :
            regime.breadthAbove50 >= 40 ? "text-regime-moderate" : "text-loss"
          )}>
            {regime.breadthAbove50}%
          </span>
        </div>

        {/* VIX */}
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-[10px] font-medium text-muted-foreground">VIX</span>
          <span className={cn(
            "text-xs font-bold tabular-nums",
            regime.vix > 25 ? "text-loss" : regime.vix > 18 ? "text-regime-cautious" : "text-profit"
          )}>
            {regime.vix.toFixed(1)}
          </span>
        </div>

        {/* Sector count */}
        {regime.sectorLeaders.length > 0 && (
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="font-medium">Sectors:</span>
            <span className="text-profit font-bold">{regime.sectorLeaders.length}↑</span>
            {regime.sectorLaggards.length > 0 && (
              <span className="text-loss font-bold">{regime.sectorLaggards.length}↓</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
