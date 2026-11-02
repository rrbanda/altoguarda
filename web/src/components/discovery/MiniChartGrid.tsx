"use client";

import { useState } from "react";
import {
  Microscope, Eye, FileText, TrendingUp, Loader2, Target,
} from "lucide-react";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import { PriceChart, type PriceLine } from "@/components/ui/PriceChart";
import type { ScanCandidateRow } from "@/lib/hooks/use-discovery";

interface MiniChartGridProps {
  candidates: ScanCandidateRow[];
  onSelect: (c: ScanCandidateRow) => void;
  onAnalyze: (symbol: string) => void;
  analyzingSymbol: string | null;
}

function queueAccent(queue: string | null): string {
  switch (queue) {
    case "ACTIONABLE": return "border-profit/40 shadow-[0_0_12px_rgba(52,211,153,0.08)]";
    case "SETTING_UP": return "border-accent/30";
    case "EXTENDED": return "border-border/30 opacity-60";
    case "DAMAGED": return "border-loss/30 opacity-50";
    default: return "border-border/40";
  }
}

function setupBadgeColor(setup: string): string {
  const map: Record<string, string> = {
    VCP: "bg-accent/10 text-accent",
    PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
    BREAKOUT: "bg-profit/10 text-profit",
    RS_LEADER: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  };
  return map[setup] ?? "bg-muted text-muted-foreground";
}

/** Placeholder mini-chart using CSS when no bars are available */
function MiniChartPlaceholder() {
  return (
    <div className="h-[100px] flex items-center justify-center">
      <div className="flex items-end gap-[2px] h-[40px]">
        {[30, 45, 35, 55, 50, 60, 55, 65, 58, 70, 68, 75, 72, 78].map((h, i) => (
          <div
            key={i}
            className="w-[4px] rounded-t-sm bg-accent/20"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function CandidateChartCard({
  c, onSelect, onAnalyze, isAnalyzing,
}: {
  c: ScanCandidateRow;
  onSelect: () => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
}) {
  const price = c.currentPrice != null ? parseFloat(c.currentPrice) : null;
  const rr = c.rewardToRisk != null ? parseFloat(c.rewardToRisk) : null;

  return (
    <div
      onClick={onSelect}
      className={cn(
        "group relative rounded-2xl border bg-card overflow-hidden cursor-pointer transition-all duration-300",
        "hover:shadow-[var(--shadow-hover)] hover:border-accent/30 hover:-translate-y-0.5",
        queueAccent(c.actionQueue)
      )}
    >
      {/* Action queue left accent stripe */}
      {c.actionQueue === "ACTIONABLE" && (
        <div className="absolute top-0 left-0 bottom-0 w-[3px] bg-profit rounded-l-2xl" />
      )}
      {c.actionQueue === "SETTING_UP" && (
        <div className="absolute top-0 left-0 bottom-0 w-[3px] bg-accent rounded-l-2xl" />
      )}

      {/* Header */}
      <div className="px-3 pt-3 pb-1 flex items-start justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold truncate">{c.symbol}</span>
            <span className={cn(
              "rounded px-1.5 py-0 text-[9px] font-bold uppercase shrink-0",
              setupBadgeColor(c.setupType)
            )}>
              {c.setupType}
            </span>
          </div>
          {c.companyName && (
            <p className="text-[10px] text-muted-foreground truncate mt-0.5">{c.companyName}</p>
          )}
        </div>
        <div className="text-right shrink-0 ml-2">
          <span className={cn(
            "text-lg font-bold tabular-nums leading-none",
            c.score >= 80 ? "text-profit" : c.score >= 60 ? "text-foreground" : "text-muted-foreground"
          )}>
            {c.score}
          </span>
          {c.actionQueue === "ACTIONABLE" && (
            <div className="text-[8px] font-bold text-profit mt-0.5">NOW</div>
          )}
        </div>
      </div>

      {/* Mini chart area */}
      <div className="px-2">
        <MiniChartPlaceholder />
      </div>

      {/* Footer metrics */}
      <div className="px-3 pb-3 pt-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="tabular-nums text-muted-foreground">
            {price != null ? formatCurrency(price) : "–"}
          </span>
          {rr != null && (
            <span className={cn(
              "tabular-nums font-semibold",
              rr >= 3 ? "text-profit" : rr >= 2 ? "text-foreground" : "text-regime-cautious"
            )}>
              {rr.toFixed(1)}:1
            </span>
          )}
          <span className={cn(
            "font-medium",
            c.volumeSignal === "ACCUMULATION" ? "text-profit" :
            c.volumeSignal === "DISTRIBUTION" ? "text-loss" : "text-muted-foreground"
          )}>
            {c.volumeSignal === "ACCUMULATION" ? "Accum" :
             c.volumeSignal === "DISTRIBUTION" ? "Dist" : "Neut"}
          </span>
        </div>

        {/* Action buttons (visible on hover) */}
        <div className="mt-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <button
            onClick={(e) => { e.stopPropagation(); onAnalyze(); }}
            disabled={isAnalyzing}
            className={cn(
              "flex-1 flex items-center justify-center gap-1 rounded-lg py-1.5 text-[10px] font-semibold transition-all",
              isAnalyzing
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-accent/10 text-accent hover:bg-accent/20"
            )}
          >
            {isAnalyzing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Microscope className="h-3 w-3" />}
          </button>
          <Link
            href={`/chat?prompt=${encodeURIComponent(`Draft a trade plan for ${c.symbol}`)}`}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-center rounded-lg bg-muted/50 px-2 py-1.5 text-[10px] text-muted-foreground hover:bg-muted transition-all"
          >
            <FileText className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function MiniChartGrid({ candidates, onSelect, onAnalyze, analyzingSymbol }: MiniChartGridProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 stagger-children">
      {candidates.map((c) => (
        <CandidateChartCard
          key={c.id}
          c={c}
          onSelect={() => onSelect(c)}
          onAnalyze={() => onAnalyze(c.symbol)}
          isAnalyzing={analyzingSymbol === c.symbol}
        />
      ))}
    </div>
  );
}
