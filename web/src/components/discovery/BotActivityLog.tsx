"use client";

import {
  Activity,
  Check,
  ChevronRight,
  DollarSign,
  FileText,
  Radar,
  ShoppingCart,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { ActivityEvent } from "@/lib/hooks/use-pipeline-activity";

interface Props {
  events: ActivityEvent[];
  scanElement?: React.ReactNode;
}

const EVENT_CONFIG: Record<
  string,
  { icon: typeof Activity; color: string; bg: string }
> = {
  scan: { icon: Radar, color: "text-accent", bg: "bg-accent/10" },
  analysis: { icon: Activity, color: "text-violet-500", bg: "bg-violet-500/10" },
  proposal: { icon: FileText, color: "text-amber-500", bg: "bg-amber-500/10" },
  order: { icon: ShoppingCart, color: "text-profit", bg: "bg-profit/10" },
  reconciliation: { icon: DollarSign, color: "text-accent", bg: "bg-accent/10" },
};

function statusIcon(event: ActivityEvent) {
  const s = event.status?.toUpperCase();
  if (s === "FILLED" || s === "COMPLETED" || s === "APPROVED") {
    return <Check className="h-2.5 w-2.5 text-profit" />;
  }
  if (s === "REJECTED" || s === "CANCELLED" || s === "FAILED") {
    return <X className="h-2.5 w-2.5 text-loss" />;
  }
  if (s === "RUNNING" || s === "PENDING") {
    return (
      <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
    );
  }
  return <ChevronRight className="h-2.5 w-2.5 text-muted-foreground" />;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function groupByDate(events: ActivityEvent[]) {
  const groups: Map<string, ActivityEvent[]> = new Map();
  for (const e of events) {
    const day = new Date(e.timestamp).toLocaleDateString([], {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const list = groups.get(day) ?? [];
    list.push(e);
    groups.set(day, list);
  }
  return groups;
}

export function BotActivityLog({ events, scanElement }: Props) {
  const grouped = groupByDate(events);

  return (
    <div className="bot-activity flex flex-col h-full">
      <div className="bot-activity__header">
        <Activity className="h-3.5 w-3.5 text-accent" />
        <span className="text-xs font-bold">Activity Log</span>
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {events.length} events
        </span>
      </div>

      {scanElement && (
        <div className="bot-activity__scan-slot">{scanElement}</div>
      )}

      <div className="bot-activity__scroll">
        {events.length === 0 && !scanElement && (
          <div className="bot-activity__empty">
            <Radar className="h-5 w-5 text-muted-foreground/30" />
            <p className="text-xs text-muted-foreground/60">
              No activity yet. Hit &ldquo;Run Now&rdquo; to start scanning.
            </p>
          </div>
        )}

        {Array.from(grouped.entries()).map(([day, dayEvents]) => (
          <div key={day} className="bot-activity__group">
            <div className="bot-activity__day-label">{day}</div>
            <div className="bot-activity__timeline">
              {dayEvents.map((event) => {
                const config =
                  EVENT_CONFIG[event.type] ?? EVENT_CONFIG.scan;
                const Icon = config.icon;

                return (
                  <div key={event.id} className="bot-activity__entry">
                    <div className="bot-activity__entry-line" />
                    <div
                      className={cn(
                        "bot-activity__entry-icon",
                        config.bg,
                      )}
                    >
                      <Icon className={cn("h-3 w-3", config.color)} />
                    </div>
                    <div className="bot-activity__entry-body">
                      <div className="bot-activity__entry-header">
                        <span className="bot-activity__entry-time">
                          {formatTime(event.timestamp)}
                        </span>
                        {event.symbol && (
                          <span className="bot-activity__entry-symbol">
                            {event.symbol}
                          </span>
                        )}
                        {statusIcon(event)}
                      </div>
                      <p className="bot-activity__entry-detail">
                        {event.detail}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
