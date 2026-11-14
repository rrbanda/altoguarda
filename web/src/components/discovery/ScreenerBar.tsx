"use client";

import { ChevronDown, ChevronUp, Loader2, Radar, Zap, TrendingUp, Shield, Wrench, Percent } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";
import { isMechanical } from "@/lib/strategy-templates";

const STRATEGY_ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield, Wrench, Percent };

const REGIME_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  RISK_ON: { bg: "bg-profit/10", text: "text-profit", dot: "bg-profit" },
  MODERATE: { bg: "bg-regime-moderate/10", text: "text-regime-moderate", dot: "bg-regime-moderate" },
  CAUTIOUS: { bg: "bg-regime-cautious/10", text: "text-regime-cautious", dot: "bg-regime-cautious" },
  OFF: { bg: "bg-loss/10", text: "text-loss", dot: "bg-loss" },
};

const SETUP_COLORS: Record<string, string> = {
  VCP: "bg-accent/10 text-accent",
  BREAKOUT: "bg-profit/10 text-profit",
  PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
};

interface Props {
  counts: Record<string, number>;
  refreshing: boolean;
  onRefresh: () => void;
  switchOpen: boolean;
  onToggleSwitch: () => void;
  hideActions?: boolean;
}

export function ScreenerBar({
  counts,
  refreshing,
  onRefresh,
  switchOpen,
  onToggleSwitch,
  hideActions = false,
}: Props) {
  const { data, isLoading } = useRegimeStrategy();

  const hasStrategy = !!data?.strategyName;
  const Icon = STRATEGY_ICONS[data?.strategyIcon ?? ""] ?? TrendingUp;
  const regime = data?.regime ?? "MODERATE";
  const style = REGIME_STYLES[regime] ?? REGIME_STYLES.MODERATE;
  const Chevron = switchOpen ? ChevronUp : ChevronDown;

  return (
    <div className="rounded-xl border border-border/50 bg-card/60 backdrop-blur-sm">
      <div className="flex items-center gap-3 px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          {!isLoading && (
            <div className={cn(
              "flex items-center justify-center h-7 w-7 rounded-lg shrink-0",
              hasStrategy ? "bg-accent/10" : "bg-muted/40",
            )}>
              <Icon className={cn("h-3.5 w-3.5", hasStrategy ? "text-accent" : "text-muted-foreground")} />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold tracking-tight truncate">
                {isLoading ? "Loading..." : hasStrategy ? data!.strategyName : "No strategy"}
              </span>
              {hasStrategy && (
                <span className={cn(
                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold shrink-0",
                  style.bg, style.text,
                )}>
                  <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
                  {regime.replace("_", " ")}
                </span>
              )}
              {data?.automationLevel && data.automationLevel !== "assisted" && (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted-foreground shrink-0">
                  {data.automationLevel}
                </span>
              )}
            </div>
            {hasStrategy && data!.strategyTagline && (
              <p className="text-[10px] text-muted-foreground truncate">{data!.strategyTagline}</p>
            )}
          </div>
        </div>

        {hasStrategy && (
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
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

        <div className="h-5 w-px bg-border shrink-0 hidden sm:block" />

        {data && (
          <div className="hidden sm:flex items-center gap-2 text-xs shrink-0">
            <span className="text-muted-foreground">SPY</span>
            <span className={cn("font-bold tabular-nums",
              (data.spyChange ?? 0) >= 0 ? "text-profit" : "text-loss"
            )}>
              {(data.spyChange ?? 0) >= 0 ? "+" : ""}{(data.spyChange ?? 0).toFixed(2)}%
            </span>
            <span className="text-muted-foreground">VIX</span>
            <span className={cn("font-bold tabular-nums",
              (data.vixLevel ?? 0) > 25 ? "text-loss" : (data.vixLevel ?? 0) > 18 ? "text-regime-cautious" : "text-foreground"
            )}>
              {(data.vixLevel ?? 0).toFixed(1)}
            </span>
          </div>
        )}

        <div className="flex-1" />

        <div className="flex items-center gap-1.5 tabular-nums shrink-0">
          {isMechanical(data?.automationLevel ?? "assisted") ? (
            <>
              <span className="text-muted-foreground text-[10px] uppercase">Results</span>
              <span className="font-bold text-accent">{counts.ACTIONABLE ?? 0}</span>
            </>
          ) : (
            <>
              <span className="font-bold text-profit" title="Triggered">{counts.ACTIONABLE ?? 0}</span>
              <span className="text-muted-foreground/60">&rarr;</span>
              <span className="font-bold" title="Setup">{counts.ON_DECK ?? 0}</span>
              <span className="text-muted-foreground/60">&rarr;</span>
              <span className="font-bold text-muted-foreground" title="Watchlist">{counts.WATCHLIST ?? 0}</span>
            </>
          )}
        </div>

        {!hideActions && (
          <>
            <div className="h-5 w-px bg-border shrink-0" />

            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                refreshing
                  ? "cursor-not-allowed text-muted-foreground opacity-60"
                  : "bg-accent/10 text-accent hover:bg-accent/20 active:scale-[0.98]"
              )}
            >
              {refreshing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Radar className="h-3 w-3" />
              )}
              {refreshing ? "Scanning" : "Scan"}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onToggleSwitch}
          className={cn(
            "flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all shrink-0",
            switchOpen
              ? "bg-accent/10 text-accent"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
          )}
        >
          {hasStrategy ? "Switch" : "Select"}
          <Chevron className="h-3 w-3" />
        </button>
      </div>

      {data?.regimeGuidance && (
        <div className={cn(
          "border-t border-border/30 px-4 py-1.5 text-[11px] leading-relaxed line-clamp-1",
          style.bg, "text-muted-foreground/80",
        )}>
          <span className={cn("font-medium mr-1.5", style.text)}>
            {data.scanLabel}
          </span>
          {data.regimeGuidance}
        </div>
      )}
    </div>
  );
}
