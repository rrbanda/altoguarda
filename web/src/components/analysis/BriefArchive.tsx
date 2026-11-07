"use client";

import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { getConviction } from "./conviction";
import { hasAnyAnalysis, type AnalysisEntry } from "./phases";

function relativeAge(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function BriefArchive({
  entries,
  selectedId,
  runningSymbol,
  onSelect,
  onDelete,
}: {
  entries: AnalysisEntry[];
  selectedId: string | null;
  runningSymbol: string | null;
  onSelect: (runId: string) => void;
  onDelete?: (runId: string, symbol: string) => void;
}) {
  if (entries.length === 0) return null;

  return (
    <aside className="analysis-archive" aria-label="Recent analysis runs">
      <p className="analysis-archive__label">Runs</p>
      <div className="analysis-archive__list">
        {entries.map((entry) => {
          const conviction = getConviction(entry.convictionRating);
          const runStatus = entry.runStatus?.toUpperCase() ?? "";
          const failed = runStatus === "FAILED" || runStatus === "CANCELLED";
          const needsReview =
            entry.convictionRating?.toUpperCase() === "REVIEW" || runStatus === "REVIEW";
          const isActive = selectedId === entry.runId && !runningSymbol;
          const isLive = runStatus === "RUNNING" || entry.symbol === runningSymbol;

          return (
            <div
              key={entry.runId}
              className={cn(
                "analysis-archive__row",
                isActive && "analysis-archive__row--active",
                !hasAnyAnalysis(entry) && !failed && !isLive && "opacity-55"
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(entry.runId)}
                className="analysis-archive__select tap-scale"
              >
                <span className="analysis-archive__symbol">{entry.symbol}</span>
                <span className="analysis-archive__meta">
                  {isLive && (
                    <span className="inline-flex items-center gap-1 text-accent">
                      <Loader2 className="h-3 w-3 animate-spin" />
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
                  <span className="analysis-archive__age">{relativeAge(entry.createdAt)}</span>
                </span>
              </button>
              {onDelete && !isLive && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(entry.runId, entry.symbol);
                  }}
                  className="analysis-archive__delete"
                  title={`Delete ${entry.symbol}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
