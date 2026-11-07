"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import type { AgentStatus } from "@/lib/hooks/use-agent-status";
import { Bot, Activity } from "lucide-react";

interface AgentPulseProps {
  status: AgentStatus | undefined;
  lastBriefingSummary: string | null;
  lastBriefingTime: string | null;
}

function StatusDot({ overall }: { overall: string }) {
  const color =
    overall === "ok"
      ? "bg-profit"
      : overall === "degraded"
        ? "bg-amber-500"
        : "bg-loss";

  return (
    <span className="relative flex h-2.5 w-2.5">
      {overall === "ok" && (
        <span
          className={cn(
            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-40",
            color
          )}
        />
      )}
      <span className={cn("relative inline-flex h-2.5 w-2.5 rounded-full", color)} />
    </span>
  );
}

export function AgentPulse({
  status,
  lastBriefingSummary,
  lastBriefingTime,
}: AgentPulseProps) {
  const overall = status?.overall ?? "offline";
  const label =
    overall === "ok"
      ? "Online"
      : overall === "degraded"
        ? "Degraded"
        : "Offline";

  const timeAgo = lastBriefingTime
    ? formatTimeAgo(lastBriefingTime)
    : null;

  return (
    <Card variant="glass" className="p-4" noHover>
      <CardTitle>
        <Bot className="h-3.5 w-3.5" />
        Agent
      </CardTitle>

      <div className="mt-3 flex items-center gap-2">
        <StatusDot overall={overall} />
        <span className="text-sm font-medium">{label}</span>
        {status && (
          <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">
            {status.activeSessions} session{status.activeSessions !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {status && (status.memory || status.disk) && (
        <div className="mt-2 flex gap-3 text-[10px] text-muted-foreground">
          {status.memory && (
            <span className="flex items-center gap-1">
              <Activity className="h-3 w-3" />
              Mem {status.memory.percent.toFixed(0)}%
            </span>
          )}
          {status.disk && (
            <span>Disk {status.disk.percent.toFixed(0)}%</span>
          )}
        </div>
      )}

      {lastBriefingSummary && (
        <div className="mt-3 border-t border-border pt-2.5">
          <p className="text-[10px] text-muted-foreground mb-1">
            Last briefing{timeAgo ? ` · ${timeAgo}` : ""}
          </p>
          <p className="text-xs leading-relaxed line-clamp-2">
            {lastBriefingSummary}
          </p>
        </div>
      )}
    </Card>
  );
}

function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
