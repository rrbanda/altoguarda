"use client";

import {
  ArrowRight, X, FileText, Bell, PlayCircle, ChevronDown, TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/ui/Sparkline";
import { AskAgentButton } from "@/components/ui/AskAgentButton";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface CandidateCardProps {
  candidate: DiscoverCandidate;
  isSelected: boolean;
  onClick: () => void;
  onPromote?: () => void;
  onReject?: () => void;
  onDemote?: () => void;
  onTrade?: () => void;
  preferredSetups?: string[];
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

function daysAgo(dateStr: string): number {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

export function CandidateCard({
  candidate: c,
  isSelected,
  onClick,
  onPromote,
  onReject,
  onDemote,
  onTrade,
  preferredSetups,
}: CandidateCardProps) {
  const hasPlan = c.planEntry && c.planStop && c.planTarget;
  const distance = c.distanceToPivotPct ? parseFloat(c.distanceToPivotPct) : null;
  const days = daysAgo(c.addedAt);
  const rr = c.planRewardRisk ? parseFloat(c.planRewardRisk) : null;

  // Prefer 20-day price sparkline; fall back to score history
  const priceData: number[] = [];
  if (c.priceHistory) {
    try {
      const history = JSON.parse(c.priceHistory) as Array<{ close: number }>;
      for (const h of history) {
        if (typeof h.close === "number" && Number.isFinite(h.close)) {
          priceData.push(h.close);
        }
      }
    } catch {
      /* ignore */
    }
  }
  const scoreData: number[] = [];
  if (priceData.length < 2 && c.scoreHistory) {
    try {
      const history = JSON.parse(c.scoreHistory) as Array<{ score: number }>;
      for (const h of history) scoreData.push(h.score);
    } catch {
      /* ignore */
    }
  }
  const sparkData = priceData.length >= 2 ? priceData : scoreData;
  const pivotNum = c.pivotPrice ? parseFloat(c.pivotPrice) : null;
  const sparkPivot =
    priceData.length >= 2 && pivotNum != null && Number.isFinite(pivotNum)
      ? pivotNum
      : null;

  return (
    <div
      onClick={onClick}
      className={cn(
        "group rounded-xl border bg-card px-3 py-2.5 cursor-pointer transition-all duration-200",
        "hover:border-[var(--border-focus)] hover:-translate-y-px",
        isSelected && "border-accent/50 bg-accent/[0.04]",
        !isSelected && "border-border/60",
        c.stage === "ACTIONABLE" && c.alertActive && "border-profit/30",
      )}
    >
      {/* Row 1: Symbol + Score */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold tracking-tight">{c.symbol}</span>
          {c.setupType && c.setupType !== "NONE" && (
            <span className={cn(
              "rounded px-1.5 py-0 text-[9px] font-bold uppercase",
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
            <span className="rounded px-1 py-0 text-[8px] font-medium bg-amber-500/10 text-amber-500">
              Off-strategy
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {sparkData.length >= 2 && (
            <Sparkline
              data={sparkData}
              pivot={sparkPivot}
              height={16}
              className="w-14 opacity-80"
            />
          )}
          <span className={cn("text-sm font-bold tabular-nums", scoreColor(c.score))}>
            {c.score}
          </span>
          {c.sepaPassCount != null && (
            <span className="text-[10px] tabular-nums text-muted-foreground">
              {c.sepaPassCount}/8
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Metadata line */}
      <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
        {c.sector && <span>{c.sector}</span>}
        {c.sector && distance !== null && <span>·</span>}
        {distance !== null && (
          <span className={cn(
            "tabular-nums font-medium",
            Math.abs(distance) <= 5 ? "text-profit" : Math.abs(distance) <= 10 ? "text-foreground" : ""
          )}>
            {distance > 0 ? "+" : ""}{distance.toFixed(1)}% to pivot
          </span>
        )}
        {c.volumeSignal === "ACCUMULATION" && (
          <span className="text-profit font-medium">Accum</span>
        )}
        {c.volumeSignal === "DISTRIBUTION" && (
          <span className="text-loss font-medium">Dist</span>
        )}
        {c.earningsDays != null && c.earningsDays <= 7 && (
          <span className="text-regime-cautious font-medium">Earn {c.earningsDays}d</span>
        )}
        <span className="ml-auto">{days}d</span>
      </div>

      {/* Row 3: Plan summary (On Deck / Actionable only) */}
      {c.stage !== "WATCHLIST" && hasPlan && (
        <div className="flex items-center gap-2 mt-1.5 text-[10px]">
          <span className="text-accent tabular-nums">E {c.planEntry}</span>
          <span className="text-loss tabular-nums">S {c.planStop}</span>
          {rr != null && (
            <span className={cn("font-semibold tabular-nums", rr >= 3 ? "text-profit" : "text-foreground")}>
              {rr.toFixed(1)}:1
            </span>
          )}
          {c.planShares && (
            <span className="text-muted-foreground">{c.planShares} sh</span>
          )}
        </div>
      )}

      {/* Row 3 alt: Explanation snippet (Qualified stage) */}
      {c.stage === "WATCHLIST" && c.explanation && (
        <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground line-clamp-1">
          {c.explanation}
        </p>
      )}

      {/* Row 4: Alert status (Actionable only) */}
      {c.stage === "ACTIONABLE" && (
        <div className="flex items-center gap-2 mt-1.5 text-[10px]">
          {c.alertActive ? (
            <span className="flex items-center gap-1 text-profit font-medium">
              <Bell className="h-3 w-3 animate-soft-pulse" /> Alert active at ${c.alertPrice}
            </span>
          ) : (
            <span className="text-muted-foreground">No alert set</span>
          )}
        </div>
      )}

      {/* Row 5: Actions (visible on hover) */}
      <div className="flex items-center gap-1.5 mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
        {onPromote && (
          <button
            onClick={(e) => { e.stopPropagation(); onPromote(); }}
            className="flex items-center gap-1 rounded-md bg-accent/10 px-2 py-1 text-[10px] font-semibold text-accent hover:bg-accent/20 transition-all"
          >
            <ArrowRight className="h-3 w-3" />
            {c.stage === "WATCHLIST" ? "On Deck" : c.stage === "ON_DECK" ? "Actionable" : ""}
          </button>
        )}
        {onTrade && (
          <button
            onClick={(e) => { e.stopPropagation(); onTrade(); }}
            className="flex items-center gap-1 rounded-md bg-profit/10 px-2 py-1 text-[10px] font-semibold text-profit hover:bg-profit/20 transition-all"
          >
            <PlayCircle className="h-3 w-3" /> Trade
          </button>
        )}
        {onDemote && (
          <button
            onClick={(e) => { e.stopPropagation(); onDemote(); }}
            className="rounded-md bg-muted/50 px-2 py-1 text-[10px] text-muted-foreground hover:bg-muted transition-all"
          >
            ← Back
          </button>
        )}
        <span onClick={(e) => e.stopPropagation()}>
          <AskAgentButton
            prompt={`Analyze ${c.symbol} — pipeline score ${c.score ?? ""}, setup type ${c.setupType ?? "unknown"}`}
          />
        </span>
        {onReject && (
          <button
            onClick={(e) => { e.stopPropagation(); onReject(); }}
            className="ml-auto rounded-md px-2 py-1 text-[10px] text-muted-foreground hover:text-loss hover:bg-loss/10 transition-all"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}
