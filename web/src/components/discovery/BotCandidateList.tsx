"use client";

import { Bot, Radar } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/ui/Sparkline";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface Props {
  candidates: DiscoverCandidate[];
  scanElement?: React.ReactNode;
}

const STAGE_LABEL: Record<string, string> = {
  ACTIONABLE: "Triggered",
  ON_DECK: "Setup",
  WATCHLIST: "Watchlist",
  EXECUTED: "Active",
  REJECTED: "Passed",
};

const STAGE_STYLE: Record<string, string> = {
  ACTIONABLE: "bg-profit/10 text-profit",
  ON_DECK: "bg-accent/10 text-accent",
  WATCHLIST: "bg-muted text-muted-foreground",
  EXECUTED: "bg-profit/10 text-profit",
  REJECTED: "bg-loss/10 text-loss",
};

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

function parseSparkData(c: DiscoverCandidate): number[] {
  let data: number[] = [];
  if (c.priceHistory) {
    try {
      const history = JSON.parse(c.priceHistory) as Array<{ close: number }>;
      for (const h of history) {
        if (typeof h.close === "number" && Number.isFinite(h.close)) {
          data.push(h.close);
        }
      }
    } catch { /* ignore */ }
  }
  if (data.length < 2 && c.scoreHistory) {
    try {
      data = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map((h) => h.score);
    } catch { /* ignore */ }
  }
  return data;
}

export function BotCandidateList({ candidates, scanElement }: Props) {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);

  return (
    <div className="bot-candidates">
      {scanElement && (
        <div className="bot-candidates__scan-slot">{scanElement}</div>
      )}

      {sorted.length === 0 && !scanElement && (
        <div className="bot-candidates__empty">
          <Radar className="h-6 w-6 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground/60">
            No candidates yet
          </p>
          <p className="text-xs text-muted-foreground/40">
            The bot will populate this list when it runs a scan
          </p>
        </div>
      )}

      {sorted.length > 0 && (
        <div className="bot-candidates__header">
          <Bot className="h-3.5 w-3.5 text-accent" />
          <span className="text-xs font-bold">Bot Identified</span>
          <span className="text-[10px] text-muted-foreground tabular-nums">
            {sorted.length} stocks
          </span>
        </div>
      )}

      <div className="bot-candidates__scroll">
        {sorted.map((c) => {
          const sparkData = parseSparkData(c);
          const distance = c.distanceToPivotPct ? parseFloat(c.distanceToPivotPct) : null;
          const hasPlan = c.planEntry && c.planStop && c.planTarget;
          const rr = c.planRewardRisk ? parseFloat(c.planRewardRisk) : null;

          return (
            <div key={c.id} className="bot-candidate-card">
              {/* Row 1: Symbol, setup, stage, score */}
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight">{c.symbol}</span>
                {c.setupType && c.setupType !== "NONE" && (
                  <span className={cn(
                    "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                    c.setupType === "VCP" ? "bg-accent/10 text-accent" :
                    c.setupType === "BREAKOUT" ? "bg-profit/10 text-profit" :
                    c.setupType === "PULLBACK" ? "bg-regime-moderate/10 text-regime-moderate" :
                    "bg-muted text-muted-foreground"
                  )}>
                    {c.setupType}
                  </span>
                )}
                <span className={cn(
                  "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                  STAGE_STYLE[c.stage] ?? "bg-muted text-muted-foreground"
                )}>
                  {STAGE_LABEL[c.stage] ?? c.stage}
                </span>
                <span className="flex-1" />
                {sparkData.length >= 2 && (
                  <Sparkline data={sparkData} height={16} className="w-14 opacity-60" />
                )}
                <span className={cn("text-sm font-bold tabular-nums", scoreColor(c.score))}>
                  {c.score}
                </span>
              </div>

              {/* Row 2: Key metrics */}
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                {c.currentPrice != null && (
                  <span className="tabular-nums font-medium text-foreground">
                    ${parseFloat(c.currentPrice).toFixed(2)}
                  </span>
                )}
                {distance !== null && (
                  <span className={cn(
                    "tabular-nums font-medium",
                    Math.abs(distance) <= 5 ? "text-profit" : ""
                  )}>
                    {distance > 0 ? "+" : ""}{distance.toFixed(1)}% to pivot
                  </span>
                )}
                {c.relativeStrength != null && (
                  <span className="tabular-nums">RS {c.relativeStrength}</span>
                )}
                {c.volumeSignal === "ACCUMULATION" && (
                  <span className="text-profit font-medium">Accum</span>
                )}
                {c.sepaPassCount != null && (
                  <span className="tabular-nums">SEPA {c.sepaPassCount}/8</span>
                )}
              </div>

              {/* Row 3: Trade plan if exists */}
              {hasPlan && (
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="text-accent tabular-nums">E {c.planEntry}</span>
                  <span className="text-loss tabular-nums">S {c.planStop}</span>
                  <span className="text-profit tabular-nums">T {c.planTarget}</span>
                  {rr != null && (
                    <span className={cn("font-semibold tabular-nums", rr >= 3 ? "text-profit" : "text-foreground")}>
                      {rr.toFixed(1)}:1
                    </span>
                  )}
                  {c.planShares != null && (
                    <span className="text-muted-foreground tabular-nums">{c.planShares} shares</span>
                  )}
                </div>
              )}

              {/* Row 4: Explanation */}
              {c.explanation && (
                <p className="text-[10px] text-muted-foreground/70 line-clamp-1">
                  {c.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
