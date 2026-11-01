"use client";

import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronsLeft,
  ChevronsRight,
  CalendarDays,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

const speeds = ["1x", "2x", "5x", "10x"] as const;

export default function ReplayPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Replay</h1>
        <p className="text-sm text-muted-foreground">
          Historical trade replay
        </p>
      </div>

      {/* Replay mode banner */}
      <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-5 py-3">
        <div className="h-2.5 w-2.5 rounded-full bg-amber-500 animate-pulse" />
        <span className="text-sm font-bold uppercase tracking-wider text-amber-500">
          Replay Mode
        </span>
      </div>

      {/* Date picker section */}
      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Date Range
          </h2>
        </div>
        <div className="flex flex-wrap gap-4">
          <div className="flex-1 min-w-[180px]">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Start Date
            </label>
            <input
              type="date"
              defaultValue="2026-10-01"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              End Date
            </label>
            <input
              type="date"
              defaultValue="2026-10-31"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>
      </Card>

      {/* Playback controls */}
      <Card className="p-4">
        <div className="flex items-center justify-center gap-3">
          <button
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Jump to start"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Rewind"
          >
            <ChevronsLeft className="h-5 w-5" />
          </button>
          <button
            className="rounded-full bg-accent p-3 text-accent-foreground shadow-sm hover:bg-accent/90 transition-colors"
            aria-label="Play"
          >
            <Play className="h-5 w-5" />
          </button>
          <button
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Fast forward"
          >
            <ChevronsRight className="h-5 w-5" />
          </button>
          <button
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Jump to end"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          {/* Speed selector */}
          <div className="ml-4 flex items-center gap-1 rounded-lg bg-muted p-1">
            {speeds.map((speed) => (
              <button
                key={speed}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  speed === "1x"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {speed}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Main area — empty state */}
      <Card>
        <EmptyState
          icon={Play}
          title="Select a date range to begin replay"
          description="Replay historical market conditions and see how the trading pipeline would have responded."
        />
      </Card>
    </div>
  );
}
