"use client";

import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/Card";
import { Newspaper, ChevronRight } from "lucide-react";

interface AgentPulseProps {
  lastBriefingSummary: string | null;
  lastBriefingTime: string | null;
}

export function AgentPulse({
  lastBriefingSummary,
  lastBriefingTime,
}: AgentPulseProps) {
  const timeAgo = lastBriefingTime
    ? formatTimeAgo(lastBriefingTime)
    : null;

  return (
    <Card variant="glass" className="p-4 h-full" noHover>
      <div className="flex items-center justify-between">
        <CardTitle>
          <Newspaper className="h-3.5 w-3.5" />
          Latest Briefing
        </CardTitle>
        <Link
          href="/briefings"
          className="text-[10px] font-medium text-accent hover:underline inline-flex items-center gap-0.5"
        >
          All <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      {lastBriefingSummary ? (
        <div className="mt-3">
          {timeAgo && (
            <p className="text-[10px] text-muted-foreground mb-1.5">
              {timeAgo}
            </p>
          )}
          <div className="rounded-lg bg-accent/5 border border-accent/10 px-3 py-2.5">
            <p className="text-xs leading-relaxed line-clamp-3">
              {lastBriefingSummary}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground italic">
          No briefings yet — the agent generates these during morning routine.
        </p>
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
