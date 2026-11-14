"use client";

import { Brain, CheckCircle2, Clock, ExternalLink, Radar, ScanSearch, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { getConviction, formatRatingWordmark } from "./conviction";
import type { PersistedAnalysisRun } from "@/lib/hooks/use-analysis";
import type { DiscoverPick } from "./AnalysisCommandBar";

interface Props {
  runs: PersistedAnalysisRun[];
  pipelineCount?: number;
  pendingCandidates?: DiscoverPick[];
  strategyName?: string;
}

function phaseCount(run: PersistedAnalysisRun): string {
  const completed = run.completedPhases?.length ?? 0;
  return `${completed}/6 phases`;
}

function planStatus(run: PersistedAnalysisRun): string | null {
  if (run.proposalId) return "Plan drafted";
  const conv = run.convictionRating?.toUpperCase();
  if (conv === "BUY" || conv === "STRONG_BUY") return "Pending review";
  return null;
}

function parseLevel(val: string | null | undefined): string | null {
  if (!val) return null;
  const n = parseFloat(val);
  return Number.isFinite(n) ? `$${n.toFixed(2)}` : null;
}

export function BotRunsList({ runs, pipelineCount = 0, pendingCandidates = [], strategyName }: Props) {
  if (runs.length === 0 && pipelineCount === 0) {
    return (
      <div className="bot-candidates__empty">
        <ScanSearch className="h-6 w-6 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground/60">Waiting for Discover</p>
        <p className="text-xs text-muted-foreground/40">
          Run a Discover scan first — the bot will auto-analyze candidates it finds
        </p>
      </div>
    );
  }

  if (runs.length === 0 && pipelineCount > 0) {
    return (
      <div className="bot-candidates__empty">
        <Radar className="h-6 w-6 text-accent/40 animate-pulse" />
        <p className="text-sm text-muted-foreground/60">
          {pendingCandidates.length} candidate{pendingCandidates.length !== 1 ? "s" : ""} queued
        </p>
        <p className="text-xs text-muted-foreground/40">
          {strategyName
            ? `From ${strategyName} — bot will analyze during market hours`
            : "Bot will analyze during market hours"}
        </p>
        {pendingCandidates.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 justify-center">
            {pendingCandidates.slice(0, 8).map((c) => (
              <span
                key={c.symbol}
                className="rounded-md bg-muted/60 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
              >
                {c.symbol}
                {c.score != null && (
                  <span className="ml-1 text-accent tabular-nums">{c.score}</span>
                )}
              </span>
            ))}
            {pendingCandidates.length > 8 && (
              <span className="text-[10px] text-muted-foreground/40">
                +{pendingCandidates.length - 8} more
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bot-candidates__scroll">
      {runs.map((run) => {
        const theme = getConviction(run.convictionRating ?? undefined);
        const status = planStatus(run);
        const entry = parseLevel(run.entryPriceHint);
        const stop = parseLevel(run.stopPriceHint);
        const target = parseLevel(run.targetPriceHint);
        const hasPlan = entry && stop && target;
        const payload = run.resultPayload as Record<string, unknown> | null;
        const confidence = payload?.confidence as string | undefined;
        const isRunning = run.status === "RUNNING";
        const isFailed = run.status === "FAILED";

        return (
          <div
            key={run.runId}
            className={cn(
              "bot-candidate-card",
              isRunning && "animate-pulse",
            )}
          >
            {/* Row 1: Symbol + conviction badge + phases */}
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold tracking-tight">{run.symbol}</span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                  theme.bg,
                  theme.text,
                )}
              >
                {isRunning
                  ? "Running"
                  : isFailed
                    ? "Failed"
                    : formatRatingWordmark(run.convictionRating ?? undefined)}
              </span>
              {confidence && !isRunning && !isFailed && (
                <span className="text-[9px] tabular-nums text-muted-foreground">
                  {confidence}
                </span>
              )}
              <span className="flex-1" />
              <span className="text-[10px] tabular-nums text-muted-foreground">
                {phaseCount(run)}
              </span>
              {isRunning ? (
                <Brain className="h-3 w-3 text-accent animate-pulse" />
              ) : isFailed ? (
                <XCircle className="h-3 w-3 text-loss" />
              ) : (
                <CheckCircle2 className="h-3 w-3 text-profit/60" />
              )}
            </div>

            {/* Row 2: Status + time */}
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
              {status && (
                <span
                  className={cn(
                    "font-medium",
                    run.proposalId ? "text-profit" : "text-accent",
                  )}
                >
                  {status}
                </span>
              )}
              {isFailed && run.errorMessage && (
                <span className="text-loss truncate max-w-[200px]">
                  {run.errorMessage}
                </span>
              )}
              <span className="flex-1" />
              <Clock className="h-2.5 w-2.5" />
              <TimeAgo timestamp={run.startedAt} />
            </div>

            {/* Row 3: Trade plan levels */}
            {hasPlan && !isRunning && !isFailed && (
              <div className="flex items-center gap-2 text-[10px]">
                <span className="text-accent tabular-nums">E {entry}</span>
                <span className="text-loss tabular-nums">S {stop}</span>
                <span className="text-profit tabular-nums">T {target}</span>
              </div>
            )}

            {/* Row 4: Link to proposal */}
            {run.proposalId && (
              <a
                href={`/proposals?id=${run.proposalId}`}
                className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
              >
                <ExternalLink className="h-2.5 w-2.5" />
                View Proposal
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
