"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import { getConviction } from "./conviction";
import { completedPhaseCount, hasAnyAnalysis, PHASES, type AnalysisEntry } from "./phases";

export function BriefArchive({
  entries,
  selectedId,
  runningSymbol,
  onSelect,
}: {
  entries: AnalysisEntry[];
  selectedId: string | null;
  runningSymbol: string | null;
  onSelect: (runId: string) => void;
}) {
  if (entries.length === 0) return null;

  return (
    <div className="analysis-archive" aria-label="Recent analysis runs">
      <p className="analysis-archive__label">Recent</p>
      <div className="analysis-archive__chips">
        {entries.map((entry) => {
          const conviction = getConviction(entry.convictionRating);
          const runStatus = entry.runStatus?.toUpperCase() ?? "";
          const failed = runStatus === "FAILED" || runStatus === "CANCELLED";
          const needsReview =
            entry.convictionRating?.toUpperCase() === "REVIEW" || runStatus === "REVIEW";
          const isActive = selectedId === entry.runId && !runningSymbol;
          const isLive = runStatus === "RUNNING" || entry.symbol === runningSymbol;
          const completed = completedPhaseCount(entry);

          return (
            <button
              key={entry.runId}
              type="button"
              onClick={() => onSelect(entry.runId)}
              className={cn(
                "analysis-archive__chip tap-scale",
                isActive && "analysis-archive__chip--active",
                !hasAnyAnalysis(entry) && !failed && !isLive && "opacity-60"
              )}
              title={
                entry.companyName
                  ? `${entry.symbol} · ${entry.companyName}`
                  : entry.symbol
              }
            >
              <span className="font-semibold tabular-nums text-foreground">
                {entry.symbol}
              </span>
              {isLive && (
                <span className="inline-flex items-center gap-1 text-accent">
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  Live
                </span>
              )}
              {failed && <span className="text-loss">Failed</span>}
              {!failed && !isLive && needsReview && (
                <span className="text-muted-foreground">Review</span>
              )}
              {!failed && !isLive && conviction.label !== "Pending" && !needsReview && (
                <span className={cn("analysis-archive__conviction", conviction.text)}>
                  {conviction.label}
                </span>
              )}
              <span className="text-muted-foreground tabular-nums hidden sm:inline">
                {completed}/{PHASES.length}
              </span>
              <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
