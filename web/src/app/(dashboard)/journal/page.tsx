"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, CheckCircle2, XCircle, HelpCircle, BookOpen } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton, CardSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useJournal } from "@/lib/hooks/use-journal";
import type { JournalEntry } from "@/types/trading";

interface JournalApiEntry {
  id: number;
  positionId?: number;
  symbol: string;
  setupType: string;
  entryDate: string;
  exitDate?: string;
  entryPrice: string;
  exitPrice?: string;
  rMultiple?: string;
  entryRationale?: string;
  exitAnalysis?: string;
  lessons?: string;
  ruleAdherence?: Record<string, boolean>;
  tags: string[];
  wouldTakeAgain?: "YES" | "NO" | "MAYBE";
  createdAt: string;
  updatedAt?: string;
}

interface JournalApiResponse {
  entries: JournalApiEntry[];
}

function mapJournalEntry(raw: JournalApiEntry): JournalEntry {
  return {
    id: raw.id,
    positionId: raw.positionId,
    symbol: raw.symbol,
    setupType: raw.setupType as JournalEntry["setupType"],
    entryDate: raw.entryDate,
    exitDate: raw.exitDate,
    entryPrice: parseFloat(raw.entryPrice) || 0,
    exitPrice: raw.exitPrice ? parseFloat(raw.exitPrice) : undefined,
    rMultiple: raw.rMultiple ? parseFloat(raw.rMultiple) : undefined,
    entryRationale: raw.entryRationale,
    exitAnalysis: raw.exitAnalysis,
    lessons: raw.lessons,
    ruleAdherence: raw.ruleAdherence,
    tags: raw.tags ?? [],
    wouldTakeAgain: raw.wouldTakeAgain,
    createdAt: raw.createdAt,
  };
}

const setupBadgeColor: Record<string, string> = {
  VCP: "bg-blue-500/10 text-blue-500",
  PULLBACK: "bg-purple-500/10 text-purple-500",
  BREAKOUT: "bg-amber-500/10 text-amber-500",
  PEAD: "bg-teal-500/10 text-teal-500",
};

const wouldTakeConfig: Record<
  string,
  { icon: typeof CheckCircle2; color: string; bg: string }
> = {
  YES: { icon: CheckCircle2, color: "text-green-500", bg: "bg-green-500/10" },
  NO: { icon: XCircle, color: "text-red-500", bg: "bg-red-500/10" },
  MAYBE: { icon: HelpCircle, color: "text-amber-500", bg: "bg-amber-500/10" },
};

function rMultipleColor(r?: number): string {
  if (r == null) return "text-muted-foreground";
  if (r > 0) return "text-profit";
  if (r < 0) return "text-loss";
  return "text-muted-foreground";
}

function formatR(r?: number): string {
  if (r == null) return "\u2014";
  const sign = r >= 0 ? "+" : "";
  return `${sign}${r.toFixed(1)}R`;
}

function JournalLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-12 rounded-full" />
            <Skeleton className="h-4 w-20" />
            <div className="flex-1" />
            <Skeleton className="h-5 w-12 rounded-full" />
          </div>
          <div className="mt-3 border-t border-border pt-3">
            <Skeleton className="h-4 w-3/4" />
            <div className="mt-2 flex gap-1">
              <Skeleton className="h-4 w-10 rounded" />
              <Skeleton className="h-4 w-12 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function JournalPage() {
  const { data, error, isLoading } = useJournal() as {
    data: JournalApiResponse | undefined;
    error: Error | undefined;
    isLoading: boolean;
  };
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  function toggleExpand(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  if (isLoading) return <JournalLoadingSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Journal</h1>
        <EmptyState
          icon={BookOpen}
          title="Failed to load journal"
          description={error.message || "An error occurred while fetching journal entries."}
        />
      </div>
    );
  }

  const entries: JournalEntry[] = (data?.entries ?? []).map(mapJournalEntry);

  if (entries.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Journal</h1>
        <EmptyState
          icon={BookOpen}
          title="Your journal awaits"
          description="Every trade tells a story. When you close positions, journal entries are created automatically with entry/exit data, R-multiples, and lessons learned."
          actionLabel="View Positions"
          actionHref="/positions"
          mood="info"
        />
      </div>
    );
  }

  const yesCount = entries.filter((j) => j.wouldTakeAgain === "YES").length;
  const noCount = entries.filter((j) => j.wouldTakeAgain === "NO").length;
  const maybeCount = entries.filter(
    (j) => j.wouldTakeAgain === "MAYBE"
  ).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Trade Journal</h1>

      {/* Journal entries */}
      <div className="space-y-3">
        {entries.map((entry) => {
          const isExpanded = expanded.has(entry.id);

          return (
            <Card key={entry.id} className="p-0 overflow-hidden">
              {/* Clickable header */}
              <button
                onClick={() => toggleExpand(entry.id)}
                className="flex w-full items-center gap-3 p-4 text-left hover:bg-muted/50 transition-colors"
              >
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}

                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <span className="text-base font-bold">{entry.symbol}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium",
                      setupBadgeColor[entry.setupType] ?? "bg-muted text-muted-foreground"
                    )}
                  >
                    {entry.setupType}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {entry.entryDate}
                  </span>
                </div>

                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
                    rMultipleColor(entry.rMultiple),
                    entry.rMultiple != null && entry.rMultiple > 0
                      ? "bg-green-500/10"
                      : entry.rMultiple != null && entry.rMultiple < 0
                        ? "bg-red-500/10"
                        : "bg-muted"
                  )}
                >
                  {formatR(entry.rMultiple)}
                </span>
              </button>

              {/* Collapsed preview */}
              {!isExpanded && (
                <div className="border-t border-border px-4 pb-3 pt-2">
                  <p className="truncate text-sm text-muted-foreground">
                    {entry.entryRationale}
                  </p>
                  {entry.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {entry.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Expanded content */}
              {isExpanded && (
                <div className="space-y-4 border-t border-border px-4 pb-4 pt-3">
                  {/* Entry rationale */}
                  <div>
                    <h4 className="mb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Entry Rationale
                    </h4>
                    <p className="text-sm">{entry.entryRationale}</p>
                  </div>

                  {/* Exit analysis */}
                  {entry.exitAnalysis && (
                    <div>
                      <h4 className="mb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Exit Analysis
                      </h4>
                      <p className="text-sm">{entry.exitAnalysis}</p>
                    </div>
                  )}

                  {/* Lessons */}
                  {entry.lessons && (
                    <div>
                      <h4 className="mb-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                        Lessons
                      </h4>
                      <p className="text-sm">{entry.lessons}</p>
                    </div>
                  )}

                  {/* Entry/Exit prices + Would take again */}
                  <div className="flex flex-wrap items-center gap-4 rounded-lg bg-muted/50 p-3 text-sm">
                    <div>
                      <span className="text-xs text-muted-foreground">
                        Entry
                      </span>
                      <p className="font-medium tabular-nums">
                        {formatCurrency(entry.entryPrice)}
                      </p>
                    </div>
                    {entry.exitPrice != null && (
                      <div>
                        <span className="text-xs text-muted-foreground">
                          Exit
                        </span>
                        <p className="font-medium tabular-nums">
                          {formatCurrency(entry.exitPrice)}
                        </p>
                      </div>
                    )}
                    {entry.wouldTakeAgain && (
                      <div className="ml-auto">
                        {(() => {
                          const cfg = wouldTakeConfig[entry.wouldTakeAgain];
                          if (!cfg) return null;
                          const WtaIcon = cfg.icon;
                          return (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium",
                                cfg.bg,
                                cfg.color
                              )}
                            >
                              <WtaIcon className="h-3 w-3" />
                              Would take again: {entry.wouldTakeAgain}
                            </span>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  {entry.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {entry.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Would take again summary */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-medium text-muted-foreground">
          Would Take Again Summary
        </h3>
        <div className="flex gap-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <span className="text-sm font-medium">YES</span>
            <span className="rounded-full bg-green-500/10 px-2 py-0.5 text-xs font-bold text-green-500 tabular-nums">
              {yesCount}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-red-500" />
            <span className="text-sm font-medium">NO</span>
            <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-bold text-red-500 tabular-nums">
              {noCount}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-amber-500" />
            <span className="text-sm font-medium">MAYBE</span>
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-500 tabular-nums">
              {maybeCount}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
