"use client";

import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/ui/Sparkline";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface Props {
  candidate: DiscoverCandidate;
  isSelected: boolean;
  onClick: () => void;
  preferredSetups?: string[];
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

export function PipelineRailRow({ candidate: c, isSelected, onClick, preferredSetups }: Props) {
  const distance = c.distanceToPivotPct ? parseFloat(c.distanceToPivotPct) : null;

  let sparkData: number[] = [];
  if (c.priceHistory) {
    try {
      const history = JSON.parse(c.priceHistory) as Array<{ close: number }>;
      for (const h of history) {
        if (typeof h.close === "number" && Number.isFinite(h.close)) {
          sparkData.push(h.close);
        }
      }
    } catch { /* ignore */ }
  }
  if (sparkData.length < 2 && c.scoreHistory) {
    try {
      sparkData = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map((h) => h.score);
    } catch { /* ignore */ }
  }

  const hasPlan = c.planEntry && c.planStop && c.planTarget;
  const rr = c.planRewardRisk ? parseFloat(c.planRewardRisk) : null;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("rail-row w-full text-left", isSelected && "rail-row--selected")}
    >
      {/* Line 1: Symbol + badge + score + sparkline + distance */}
      <div className="flex items-center gap-1.5">
        <span className="text-[13px] font-bold tracking-tight">{c.symbol}</span>
        {c.setupType && c.setupType !== "NONE" && (
          <span className={cn(
            "rounded px-1 py-0 text-[8px] font-bold uppercase",
            c.setupType === "VCP" ? "bg-accent/10 text-accent" :
            c.setupType === "BREAKOUT" ? "bg-profit/10 text-profit" :
            c.setupType === "PULLBACK" ? "bg-regime-moderate/10 text-regime-moderate" :
            "bg-muted text-muted-foreground"
          )}>
            {c.setupType}
          </span>
        )}
        {preferredSetups && c.setupType && c.setupType !== "NONE" && c.setupType !== "SEPA" &&
          !preferredSetups.includes(c.setupType) && (
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" title="Off-strategy" />
        )}
        <span className="ml-auto flex items-center gap-1.5">
          {sparkData.length >= 2 && (
            <Sparkline data={sparkData} height={14} className="w-12 opacity-70" />
          )}
          <span className={cn("text-[13px] font-bold tabular-nums", scoreColor(c.score))}>
            {c.score}
          </span>
        </span>
      </div>

      {/* Line 2: Key metrics or plan summary */}
      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        {distance !== null && (
          <span className={cn(
            "tabular-nums font-medium",
            Math.abs(distance) <= 5 ? "text-profit" : Math.abs(distance) <= 10 ? "text-foreground" : ""
          )}>
            {distance > 0 ? "+" : ""}{distance.toFixed(1)}%
          </span>
        )}
        {c.relativeStrength != null && (
          <span className="tabular-nums">RS {c.relativeStrength}</span>
        )}
        {c.volumeSignal === "ACCUMULATION" && (
          <span className="text-profit font-medium">Accum</span>
        )}
        {hasPlan && rr != null && (
          <span className={cn("tabular-nums font-semibold", rr >= 3 ? "text-profit" : "")}>
            {rr.toFixed(1)}:1
          </span>
        )}
        {hasPlan && c.planEntry && (
          <span className="tabular-nums text-accent">E {c.planEntry}</span>
        )}
        {!hasPlan && c.explanation && (
          <span className="min-w-0 truncate">{c.explanation.slice(0, 40)}</span>
        )}
      </div>
    </button>
  );
}
