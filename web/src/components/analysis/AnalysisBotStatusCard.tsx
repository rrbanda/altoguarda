"use client";

import { Activity, BarChart3, Circle, Clock, FileText, Radar, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { useAgentStatus } from "@/lib/hooks/use-agent-status";
import { getConviction } from "./conviction";
import type { PersistedAnalysisRun } from "@/lib/hooks/use-analysis";

interface Props {
  botRuns: PersistedAnalysisRun[];
  pipelineCount: number;
  pendingCount: number;
  strategyName?: string;
}

function convictionDistribution(runs: PersistedAnalysisRun[]) {
  const dist: Record<string, number> = {};
  for (const r of runs) {
    if (r.convictionRating) {
      const key = r.convictionRating.toUpperCase();
      dist[key] = (dist[key] ?? 0) + 1;
    }
  }
  return Object.entries(dist)
    .sort(([, a], [, b]) => b - a)
    .map(([rating, count]) => ({ rating, count }));
}

export function AnalysisBotStatusCard({ botRuns, pipelineCount, pendingCount, strategyName }: Props) {
  const { data: agentStatus } = useAgentStatus();
  const isOnline = agentStatus?.online ?? false;
  const overall = agentStatus?.overall ?? "offline";

  const lastRun = botRuns[0];
  const completed = botRuns.filter((r) => r.status === "COMPLETED" || r.status === "REVIEW");
  const buyish = botRuns.filter(
    (r) => r.convictionRating === "BUY" || r.convictionRating === "STRONG_BUY",
  );
  const proposalsCreated = botRuns.filter((r) => r.proposalId != null);
  const dist = convictionDistribution(completed);
  const totalCompleted = completed.length;

  return (
    <div className="bot-status flex flex-col gap-3">
      {/* Agent status */}
      <div className="bot-status__header">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "bot-status__dot",
              isOnline ? "bot-status__dot--online" : "bot-status__dot--offline",
            )}
          />
          <div>
            <p className="text-sm font-bold">
              {overall === "ok"
                ? "Bot Active"
                : overall === "degraded"
                  ? "Bot Degraded"
                  : "Bot Offline"}
            </p>
            {lastRun && (
              <p className="text-[10px] text-muted-foreground">
                Last analysis <TimeAgo timestamp={lastRun.startedAt} />
              </p>
            )}
          </div>
        </div>
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide",
            isOnline
              ? "bg-profit/10 text-profit"
              : "bg-muted text-muted-foreground",
          )}
        >
          {isOnline ? "Online" : "Offline"}
        </span>
      </div>

      {/* Session metrics */}
      <div className="bot-status__metrics">
        <p className="bot-status__section-label">Session</p>
        <div className="bot-status__metric-grid">
          <div className="bot-status__metric">
            <Activity className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{botRuns.length}</span>
            <span className="bot-status__metric-label">Analyzed</span>
          </div>
          <div className="bot-status__metric">
            <Zap className="h-3 w-3 text-profit" />
            <span className="bot-status__metric-value">{buyish.length}</span>
            <span className="bot-status__metric-label">Buy Signals</span>
          </div>
          <div className="bot-status__metric">
            <FileText className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{proposalsCreated.length}</span>
            <span className="bot-status__metric-label">Proposals</span>
          </div>
          <div className="bot-status__metric">
            <Clock className="h-3 w-3 text-muted-foreground" />
            <span className="bot-status__metric-value">
              {totalCompleted > 0
                ? `${Math.round((completed.filter((r) => r.completedPhases && r.completedPhases.length >= 6).length / totalCompleted) * 100)}%`
                : "—"}
            </span>
            <span className="bot-status__metric-label">Full Pass</span>
          </div>
        </div>
      </div>

      {/* Pipeline source */}
      <div className="bot-status__metrics">
        <p className="bot-status__section-label">Pipeline</p>
        <div className="bot-status__metric-grid">
          <div className="bot-status__metric">
            <Radar className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{pipelineCount}</span>
            <span className="bot-status__metric-label">
              {strategyName ? "From Discover" : "Candidates"}
            </span>
          </div>
          <div className="bot-status__metric">
            <Clock className="h-3 w-3 text-muted-foreground" />
            <span className="bot-status__metric-value">{pendingCount}</span>
            <span className="bot-status__metric-label">Pending</span>
          </div>
        </div>
        {pipelineCount === 0 && (
          <p className="text-[10px] text-muted-foreground/50 mt-1">
            Run a Discover scan to feed candidates
          </p>
        )}
        {strategyName && pipelineCount > 0 && (
          <p className="text-[10px] text-muted-foreground/50 mt-1">
            {strategyName}
          </p>
        )}
      </div>

      {/* Conviction distribution */}
      {dist.length > 0 && (
        <div className="bot-status__pnl">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Conviction Distribution
            </span>
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {dist.map(({ rating, count }) => {
              const theme = getConviction(rating);
              const pct = totalCompleted > 0 ? (count / totalCompleted) * 100 : 0;
              return (
                <div key={rating} className="flex items-center gap-2">
                  <span className={cn("text-[10px] font-semibold w-16 truncate", theme.text)}>
                    {theme.label}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn("h-full rounded-full transition-all", theme.bg)}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[9px] tabular-nums text-muted-foreground w-6 text-right">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty state */}
      {botRuns.length === 0 && (
        <div className="bot-status__positions-empty">
          <Circle className="h-3.5 w-3.5 text-muted-foreground/40" />
          <span className="text-[11px] text-muted-foreground/60">
            {pipelineCount === 0
              ? "Waiting for Discover pipeline"
              : `${pendingCount} candidate${pendingCount !== 1 ? "s" : ""} queued for analysis`}
          </span>
        </div>
      )}
    </div>
  );
}
