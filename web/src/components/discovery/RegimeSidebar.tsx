"use client";

import {
  Shield,
  TrendingUp,
  TrendingDown,
  Activity,
  BarChart3,
  Clock,
  Lock,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn, regimeBgColor } from "@/lib/utils";
import type { RegimeData } from "@/lib/hooks/use-market-regime";

interface RegimeSidebarProps {
  regime: RegimeData | null;
  isLoading: boolean;
}

function regimeGlow(r: string): string {
  switch (r) {
    case "RISK_ON": return "glow-profit";
    case "OFF": return "glow-loss";
    default: return "";
  }
}

export function RegimeSidebar({ regime, isLoading }: RegimeSidebarProps) {
  if (!regime || isLoading) return null;


  const isRiskOff = regime.regime === "OFF";

  return (
    <div className="space-y-4">
      {/* Regime badge card */}
      <Card className={cn("p-4", regimeGlow(regime.regime))} noHover>
        <div className="flex items-center gap-3 mb-3">
          <div className={cn(
            "rounded-xl p-2.5",
            regime.regime === "RISK_ON" ? "bg-profit/10" :
            regime.regime === "OFF" ? "bg-loss/10" :
            "bg-muted"
          )}>
            <Shield className={cn(
              "h-5 w-5",
              regime.regime === "RISK_ON" ? "text-profit" :
              regime.regime === "OFF" ? "text-loss" :
              regime.regime === "CAUTIOUS" ? "text-regime-cautious" :
              "text-regime-moderate"
            )} />
          </div>
          <div>
            <span className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-bold",
              regimeBgColor(regime.regime)
            )}>
              <span className={cn(
                "h-2 w-2 rounded-full",
                regime.regime === "RISK_ON" ? "bg-regime-on animate-soft-pulse" :
                regime.regime === "OFF" ? "bg-regime-off animate-soft-pulse" :
                regime.regime === "CAUTIOUS" ? "bg-regime-cautious" :
                "bg-regime-moderate"
              )} />
              {regime.regime.replace("_", " ")}
            </span>
          </div>
        </div>

        {/* Index performance */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-muted/30 px-2.5 py-2">
            <span className="text-muted-foreground">SPY</span>
            <span className={cn(
              "font-bold tabular-nums",
              regime.spyChange >= 0 ? "text-profit" : "text-loss"
            )}>
              {regime.spyChange >= 0 ? "+" : ""}{regime.spyChange.toFixed(2)}%
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/30 px-2.5 py-2">
            <span className="text-muted-foreground">QQQ</span>
            <span className={cn(
              "font-bold tabular-nums",
              regime.qqqChange >= 0 ? "text-profit" : "text-loss"
            )}>
              {regime.qqqChange >= 0 ? "+" : ""}{regime.qqqChange.toFixed(2)}%
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/30 px-2.5 py-2">
            <span className="text-muted-foreground">VIX</span>
            <span className={cn(
              "font-bold tabular-nums",
              regime.vix > 25 ? "text-loss" : regime.vix > 18 ? "text-regime-cautious" : "text-foreground"
            )}>
              {regime.vix.toFixed(1)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/30 px-2.5 py-2">
            <span className="text-muted-foreground">&gt;200</span>
            <span className={cn(
              "font-bold tabular-nums",
              regime.breadthAbove200 >= 60 ? "text-profit" :
              regime.breadthAbove200 >= 40 ? "text-regime-moderate" : "text-loss"
            )}>
              {regime.breadthAbove200}%
            </span>
          </div>
        </div>

        {/* Scan gate indicator */}
        {isRiskOff && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-loss/30 bg-loss/[0.06] px-3 py-2">
            <Lock className="h-3.5 w-3.5 text-loss" />
            <span className="text-[11px] font-medium text-loss">
              New entries blocked — RISK OFF
            </span>
          </div>
        )}
      </Card>

      {/* Sector leaders/laggards */}
      {(regime.sectorLeaders.length > 0 || regime.sectorLaggards.length > 0) && (
        <Card className="p-4" noHover>
          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            Sector Rotation
          </h4>
          {regime.sectorLeaders.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center gap-1 mb-1">
                <TrendingUp className="h-3 w-3 text-profit" />
                <span className="text-[10px] text-profit font-medium">Leading</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {regime.sectorLeaders.map((s) => (
                  <span key={s} className="rounded-md bg-profit/10 px-2 py-0.5 text-[10px] font-medium text-profit">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          {regime.sectorLaggards.length > 0 && (
            <div>
              <div className="flex items-center gap-1 mb-1">
                <TrendingDown className="h-3 w-3 text-loss" />
                <span className="text-[10px] text-loss font-medium">Lagging</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {regime.sectorLaggards.map((s) => (
                  <span key={s} className="rounded-md bg-loss/10 px-2 py-0.5 text-[10px] font-medium text-loss">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Scan guidance */}
      {regime.scanGuidance && (
        <div className="rounded-xl border border-border/50 bg-muted/20 p-3">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {regime.scanGuidance}
          </p>
        </div>
      )}

      {/* Freshness */}
      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
        <Clock className="h-3 w-3" />
        <span>
          {regime.source === "agent" ? "Live" : "Fallback"} ·{" "}
          {new Date(regime.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </div>
  );
}
