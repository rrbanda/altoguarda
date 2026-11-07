"use client";

import { cn } from "@/lib/utils";
import { Brain, RefreshCw, Loader2, LayoutDashboard, List } from "lucide-react";
import type { SettlementStats } from "@/lib/hooks/use-reflections";
import {
  THESIS_OUTCOMES,
  STATUSES,
  type ThesisFilter,
  type StatusFilter,
} from "./helpers";

interface Props {
  stats: SettlementStats | undefined;
  thesisFilter: ThesisFilter;
  setThesisFilter: (f: ThesisFilter) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (f: StatusFilter) => void;
  symbolFilter: string;
  setSymbolFilter: (s: string) => void;
  stageView: "dashboard" | "timeline";
  onViewChange: (view: "dashboard" | "timeline") => void;
  onSettlement: () => void;
  isSettling: boolean;
  pendingCount: number;
  failedCount: number;
}

export function ReflectionsCommandBar({
  thesisFilter,
  setThesisFilter,
  statusFilter,
  setStatusFilter,
  symbolFilter,
  setSymbolFilter,
  stageView,
  onViewChange,
  onSettlement,
  isSettling,
  pendingCount,
  failedCount,
}: Props) {
  return (
    <div className="reflections-command-bar">
      {/* Title */}
      <div className="flex items-center gap-2 shrink-0">
        <Brain className="h-4 w-4 text-accent hidden sm:block" />
        <span className="text-sm font-bold">Trade Reflections</span>
        <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent hidden sm:inline">
          Memory &amp; Learning
        </span>
      </div>

      <div className="reflections-command-bar__divider hidden sm:block" />

      {/* Status filter pills */}
      <div className="flex items-center rounded-md bg-muted/50 p-0.5">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-all",
              statusFilter === s
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Thesis filter pills — click active to deselect */}
      <div className="hidden items-center rounded-md bg-muted/50 p-0.5 lg:flex">
        {THESIS_OUTCOMES.filter((t) => t !== "ALL").map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setThesisFilter(thesisFilter === t ? "ALL" : t)}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-all",
              thesisFilter === t
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.charAt(0) + t.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="reflections-command-bar__divider hidden lg:block" />

      {/* Symbol search */}
      <input
        type="text"
        placeholder="Symbol..."
        value={symbolFilter}
        onChange={(e) => setSymbolFilter(e.target.value.toUpperCase())}
        className="hidden h-7 w-24 rounded border border-border bg-background px-2 text-xs font-semibold uppercase placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent sm:block"
      />

      <div className="reflections-command-bar__divider hidden sm:block" />

      {/* View toggle */}
      <div className="flex items-center rounded-md bg-muted/50 p-0.5">
        <button
          type="button"
          onClick={() => onViewChange("dashboard")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-all",
            stageView === "dashboard"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <LayoutDashboard className="h-3 w-3" />
          <span className="hidden sm:inline">Dashboard</span>
        </button>
        <button
          type="button"
          onClick={() => onViewChange("timeline")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-all",
            stageView === "timeline"
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <List className="h-3 w-3" />
          <span className="hidden sm:inline">Timeline</span>
        </button>
      </div>

      <div className="flex-1" />

      {/* Settlement trigger */}
      <button
        type="button"
        onClick={onSettlement}
        disabled={isSettling}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all",
          isSettling
            ? "cursor-not-allowed text-muted-foreground/50"
            : "text-accent hover:bg-accent/10 active:scale-[0.98]"
        )}
      >
        {isSettling ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <RefreshCw className="h-3 w-3" />
        )}
        <span className="hidden sm:inline">{isSettling ? "Settling..." : "Settle"}</span>
      </button>

      {/* Pending badge */}
      {pendingCount > 0 && (
        <div className="flex items-center gap-1 text-xs font-semibold text-amber-500">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500" />
          </span>
          {pendingCount}
        </div>
      )}

      {/* Failed badge */}
      {failedCount > 0 && (
        <div className="flex items-center gap-1 text-xs font-semibold text-red-500">
          <span className="h-2 w-2 rounded-full bg-red-500" />
          {failedCount}
        </div>
      )}
    </div>
  );
}
