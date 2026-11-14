"use client";

import { useState } from "react";
import { Check, Zap, TrendingUp, Shield, Wrench, Percent, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { STRATEGY_TEMPLATES } from "@/lib/strategy-templates";
import type { StrategyTemplate } from "@/lib/strategy-templates";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

const STRATEGY_ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield, Wrench, Percent };

const SETUP_COLORS: Record<string, string> = {
  VCP: "bg-accent/10 text-accent",
  BREAKOUT: "bg-profit/10 text-profit",
  PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
};

interface Props {
  candidates: DiscoverCandidate[];
  onSwitch: (strategyId: string) => Promise<void>;
  onClose: () => void;
}

function computeImpact(
  candidates: DiscoverCandidate[],
  targetTemplate: StrategyTemplate,
): number {
  const preferred = new Set(targetTemplate.preferredSetups as readonly string[]);
  return candidates.filter(
    (c) => c.setupType && c.setupType !== "NONE" && c.setupType !== "SEPA" && !preferred.has(c.setupType),
  ).length;
}

export function StrategySwitchPanel({ candidates, onSwitch, onClose }: Props) {
  const { data: rs } = useRegimeStrategy();
  const currentStrategy = rs?.strategy;
  const currentRegime = (rs?.regime ?? "MODERATE") as keyof StrategyTemplate["regimeGuidance"];
  const [confirming, setConfirming] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  async function handleConfirm(strategyId: string) {
    setSwitching(true);
    try {
      await onSwitch(strategyId);
      onClose();
    } finally {
      setSwitching(false);
      setConfirming(null);
    }
  }

  return (
    <div className="discover-switch-panel">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {STRATEGY_TEMPLATES.map((t) => {
          const isActive = currentStrategy === t.id;
          const impact = isActive ? 0 : computeImpact(candidates, t);
          const isConfirming = confirming === t.id;
          const Icon = STRATEGY_ICONS[t.icon] ?? TrendingUp;

          return (
            <div
              key={t.id}
              role="button"
              tabIndex={isActive || switching ? -1 : 0}
              aria-disabled={isActive || switching}
              onClick={() => {
                if (isActive || switching || isConfirming) return;
                if (impact === 0) {
                  void handleConfirm(t.id);
                } else {
                  setConfirming(t.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (isActive || switching || isConfirming) return;
                  if (impact === 0) {
                    void handleConfirm(t.id);
                  } else {
                    setConfirming(t.id);
                  }
                }
              }}
              className={cn(
                "relative flex flex-col gap-2 rounded-xl border p-4 text-left transition-all",
                isActive
                  ? "border-accent/50 bg-accent/[0.06] cursor-default"
                  : "border-border/60 bg-card/80 hover:border-accent/30 hover:bg-accent/[0.02] cursor-pointer",
                switching && "opacity-60 pointer-events-none",
              )}
            >
              <div className="flex items-center gap-2">
                <div className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg",
                  isActive ? "bg-accent/15" : "bg-muted/40",
                )}>
                  <Icon className={cn("h-4 w-4", isActive ? "text-accent" : "text-muted-foreground")} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold">{t.name}</span>
                    {isActive && <Check className="h-3.5 w-3.5 text-accent" />}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2">
                {t.tagline}
              </p>

              <div className="flex flex-wrap gap-1">
                {t.preferredSetups.map((s) => (
                  <span
                    key={s}
                    className={cn(
                      "rounded px-1 py-0 text-[8px] font-bold uppercase",
                      SETUP_COLORS[s] ?? "bg-muted text-muted-foreground",
                    )}
                  >
                    {s}
                  </span>
                ))}
              </div>

              <p className="text-[10px] text-muted-foreground/80 leading-relaxed line-clamp-2 mt-auto">
                {t.regimeGuidance[currentRegime]}
              </p>

              {!isActive && impact > 0 && !isConfirming && (
                <p className="flex items-center gap-1 text-[10px] text-amber-500 font-medium">
                  <AlertTriangle className="h-3 w-3" />
                  {impact} candidate{impact !== 1 ? "s" : ""} will be removed
                </p>
              )}

              {isConfirming && (
                <div
                  className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="text-[10px] text-amber-500 flex-1">
                    Switch to {t.name}? {impact} candidate{impact !== 1 ? "s" : ""} will be invalidated.
                  </p>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); void handleConfirm(t.id); }}
                    disabled={switching}
                    className="rounded-md bg-accent px-2 py-1 text-[10px] font-semibold text-accent-foreground hover:brightness-110"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setConfirming(null); }}
                    className="rounded-md px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
