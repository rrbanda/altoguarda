"use client";

import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { Radar, ChevronRight } from "lucide-react";

interface DiscoverFunnelProps {
  watchlist: number;
  onDeck: number;
  actionable: number;
}

function FunnelStage({
  label,
  count,
  color,
  widthPct,
}: {
  label: string;
  count: number;
  color: string;
  widthPct: number;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </span>
          <span className="text-sm font-bold tabular-nums">{count}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
          <div
            className={cn("h-full rounded-full transition-all duration-700 ease-out", color)}
            style={{ width: `${widthPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function DiscoverFunnel({
  watchlist,
  onDeck,
  actionable,
}: DiscoverFunnelProps) {
  const max = Math.max(watchlist, onDeck, actionable, 1);

  return (
    <Card variant="glass" className="p-4 h-full" noHover>
      <div className="flex items-center justify-between">
        <CardTitle>
          <Radar className="h-3.5 w-3.5" />
          Discover Pipeline
        </CardTitle>
        <Link
          href="/discover"
          className="text-[10px] font-medium text-accent hover:underline inline-flex items-center gap-0.5"
        >
          Open <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="mt-3 space-y-3">
        <FunnelStage
          label="Watchlist"
          count={watchlist}
          color="bg-accent/60"
          widthPct={(watchlist / max) * 100}
        />
        <FunnelStage
          label="Setup"
          count={onDeck}
          color="bg-amber-500/70"
          widthPct={(onDeck / max) * 100}
        />
        <FunnelStage
          label="Triggered"
          count={actionable}
          color="progress-gradient-profit"
          widthPct={(actionable / max) * 100}
        />
      </div>
    </Card>
  );
}
