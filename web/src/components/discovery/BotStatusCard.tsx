"use client";

import { Activity, Circle, Clock, Crosshair, DollarSign, TrendingUp, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { useAgentStatus } from "@/lib/hooks/use-agent-status";
import type { ActivityEvent } from "@/lib/hooks/use-pipeline-activity";

interface Props {
  events: ActivityEvent[];
  counts: {
    scans: number;
    analyses: number;
    proposals: number;
    orders: number;
    reconciliations: number;
  };
  positions: PositionSummary[];
  sessionPnl: number;
  candidateCount?: number;
}

export interface PositionSummary {
  symbol: string;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  currentPrice: number;
  quantity: number;
}

function countByStatus(events: ActivityEvent[], type: string, status?: string): number {
  return events.filter(
    (e) => e.type === type && (!status || e.status === status),
  ).length;
}

export function BotStatusCard({
  events,
  counts,
  positions,
  sessionPnl,
  candidateCount = 0,
}: Props) {
  const { data: agentStatus } = useAgentStatus();
  const isOnline = agentStatus?.online ?? false;
  const overall = agentStatus?.overall ?? "offline";

  const lastScan = events.find((e) => e.type === "scan");
  const filledOrders = countByStatus(events, "order", "FILLED");
  const totalProposals = countByStatus(events, "proposal");
  const closedWins = events.filter(
    (e) =>
      e.type === "reconciliation" &&
      e.detail?.toLowerCase().includes("profit"),
  ).length;
  const closedLosses = events.filter(
    (e) =>
      e.type === "reconciliation" &&
      e.detail?.toLowerCase().includes("loss"),
  ).length;
  const totalClosed = closedWins + closedLosses;
  const winRate = totalClosed > 0 ? Math.round((closedWins / totalClosed) * 100) : null;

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
            {lastScan && (
              <p className="text-[10px] text-muted-foreground">
                Last scan <TimeAgo timestamp={lastScan.timestamp} />
              </p>
            )}
          </div>
        </div>
        <span className={cn(
          "rounded-md px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide",
          isOnline
            ? "bg-profit/10 text-profit"
            : "bg-muted text-muted-foreground",
        )}>
          {isOnline ? "Online" : "Offline"}
        </span>
      </div>

      {/* Session metrics */}
      <div className="bot-status__metrics">
        <p className="bot-status__section-label">Session</p>
        <div className="bot-status__metric-grid">
          <div className="bot-status__metric">
            <Activity className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{counts.scans}</span>
            <span className="bot-status__metric-label">Scans</span>
          </div>
          <div className="bot-status__metric">
            <Crosshair className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{candidateCount}</span>
            <span className="bot-status__metric-label">Found</span>
          </div>
          <div className="bot-status__metric">
            <Zap className="h-3 w-3 text-profit" />
            <span className="bot-status__metric-value">{totalProposals}</span>
            <span className="bot-status__metric-label">Proposed</span>
          </div>
          <div className="bot-status__metric">
            <TrendingUp className="h-3 w-3 text-accent" />
            <span className="bot-status__metric-value">{filledOrders}</span>
            <span className="bot-status__metric-label">Filled</span>
          </div>
          <div className="bot-status__metric">
            <Clock className="h-3 w-3 text-muted-foreground" />
            <span className="bot-status__metric-value">
              {winRate != null ? `${winRate}%` : "—"}
            </span>
            <span className="bot-status__metric-label">Win Rate</span>
          </div>
        </div>
      </div>

      {/* Session P&L */}
      <div className="bot-status__pnl">
        <div className="flex items-center gap-1.5">
          <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Session P&amp;L
          </span>
        </div>
        <p
          className={cn(
            "text-xl font-bold tabular-nums",
            sessionPnl >= 0 ? "text-profit" : "text-loss",
          )}
        >
          {sessionPnl >= 0 ? "+" : ""}${Math.abs(sessionPnl).toFixed(2)}
        </p>
        {totalClosed > 0 && (
          <p className="text-[10px] text-muted-foreground tabular-nums">
            <span className="text-profit">{closedWins}W</span>
            {" / "}
            <span className="text-loss">{closedLosses}L</span>
          </p>
        )}
      </div>

      {/* Active positions */}
      {positions.length > 0 ? (
        <div className="bot-status__positions">
          <p className="bot-status__section-label">
            Active Positions
            <span className="bot-status__section-count">{positions.length}</span>
          </p>
          <div className="bot-status__position-list">
            {positions.map((p) => (
              <div key={p.symbol} className="bot-status__position-row">
                <span className="text-xs font-bold">{p.symbol}</span>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {p.quantity} @ ${p.currentPrice.toFixed(2)}
                </span>
                <span
                  className={cn(
                    "text-xs font-semibold tabular-nums ml-auto",
                    p.unrealizedPnl >= 0 ? "text-profit" : "text-loss",
                  )}
                >
                  {p.unrealizedPnl >= 0 ? "+" : ""}
                  ${Math.abs(p.unrealizedPnl).toFixed(2)}
                </span>
                <span
                  className={cn(
                    "text-[9px] tabular-nums",
                    p.unrealizedPnlPct >= 0 ? "text-profit" : "text-loss",
                  )}
                >
                  {p.unrealizedPnlPct >= 0 ? "+" : ""}
                  {p.unrealizedPnlPct.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bot-status__positions-empty">
          <Circle className="h-3.5 w-3.5 text-muted-foreground/40" />
          <span className="text-[11px] text-muted-foreground/60">
            No active positions
          </span>
        </div>
      )}
    </div>
  );
}
