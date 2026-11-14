"use client";

import { Brain, CheckCircle2, Clock, FileText, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import type { ActivityEvent } from "@/lib/hooks/use-pipeline-activity";

interface Props {
  events: ActivityEvent[];
}

const STATUS_ICON: Record<string, { icon: typeof CheckCircle2; color: string }> = {
  COMPLETED: { icon: CheckCircle2, color: "text-profit" },
  REVIEW: { icon: FileText, color: "text-accent" },
  FAILED: { icon: XCircle, color: "text-loss" },
  CANCELED: { icon: XCircle, color: "text-muted-foreground" },
  RUNNING: { icon: Brain, color: "text-accent" },
};

function groupByDate(events: ActivityEvent[]): Map<string, ActivityEvent[]> {
  const groups = new Map<string, ActivityEvent[]>();
  for (const e of events) {
    const date = new Date(e.timestamp).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "America/New_York",
    });
    const group = groups.get(date) ?? [];
    group.push(e);
    groups.set(date, group);
  }
  return groups;
}

export function BotAnalysisActivityLog({ events }: Props) {
  const analysisEvents = events.filter((e) => e.type === "analysis");

  if (analysisEvents.length === 0) {
    return (
      <div className="bot-activity__empty">
        <Brain className="h-6 w-6 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground/60">No analysis activity yet</p>
      </div>
    );
  }

  const grouped = groupByDate(analysisEvents);

  return (
    <div className="bot-activity__timeline">
      {Array.from(grouped.entries()).map(([date, dayEvents]) => (
        <div key={date} className="bot-activity__day">
          <div className="bot-activity__date-label">{date}</div>
          <div className="bot-activity__entries">
            {dayEvents.map((e) => {
              const { icon: Icon, color } =
                STATUS_ICON[e.status] ?? STATUS_ICON.RUNNING;
              const meta = e.metadata as Record<string, unknown> | undefined;
              const conviction = meta?.convictionRating as string | undefined;
              const phases = meta?.completedPhases as number | undefined;

              return (
                <div key={e.id} className="bot-activity__entry">
                  <div className="bot-activity__connector" />
                  <div className={cn("bot-activity__icon", color)}>
                    <Icon className="h-3 w-3" />
                  </div>
                  <div className="bot-activity__content">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">{e.symbol}</span>
                      {conviction && (
                        <span className="text-[9px] font-semibold uppercase text-muted-foreground">
                          {conviction.replace(/_/g, " ")}
                        </span>
                      )}
                      {phases != null && (
                        <span className="text-[9px] tabular-nums text-muted-foreground">
                          {phases}/6
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-muted-foreground/70 line-clamp-1">
                      {e.detail}
                    </p>
                  </div>
                  <div className="bot-activity__time">
                    <Clock className="h-2.5 w-2.5 text-muted-foreground/40" />
                    <TimeAgo timestamp={e.timestamp} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
