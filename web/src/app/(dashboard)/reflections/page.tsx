"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Brain,
  Lightbulb,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Minus,
  ChevronDown,
  ChevronRight,
  Calendar,
  Timer,
  Target,
  Zap,
  BarChart3,
  RefreshCw,
  Loader2,
  Clock,
  XCircle,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  useReflections,
  useSettlementStats,
  useTriggerSettlement,
  type TradeReflection,
  type SettlementStats,
} from "@/lib/hooks/use-reflections";

/* ── Constants ───────────────────────────────────────────────── */

const THESIS_OUTCOMES = ["ALL", "CONFIRMED", "PARTIAL", "INVALIDATED", "INCONCLUSIVE"] as const;
type ThesisFilter = (typeof THESIS_OUTCOMES)[number];

const STATUSES = ["ALL", "SETTLED", "PENDING", "FAILED"] as const;
type StatusFilter = (typeof STATUSES)[number];

/* ── Helpers ─────────────────────────────────────────────────── */

function thesisOutcomeConfig(outcome?: string) {
  switch (outcome?.toUpperCase()) {
    case "CONFIRMED":
      return { icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-500/10", border: "border-emerald-500/30", label: "Confirmed" };
    case "PARTIAL":
      return { icon: HelpCircle, color: "text-amber-500", bg: "bg-amber-500/10", border: "border-amber-500/30", label: "Partial" };
    case "INVALIDATED":
      return { icon: AlertCircle, color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30", label: "Invalidated" };
    case "INCONCLUSIVE":
      return { icon: Minus, color: "text-muted-foreground", bg: "bg-muted", border: "border-border", label: "Inconclusive" };
    default:
      return { icon: HelpCircle, color: "text-muted-foreground", bg: "bg-muted", border: "border-border", label: outcome ?? "Unknown" };
  }
}

function statusConfig(status: string) {
  switch (status) {
    case "SETTLED":
      return { color: "text-emerald-500", bg: "bg-emerald-500/10", label: "Settled" };
    case "PENDING":
      return { color: "text-amber-500", bg: "bg-amber-500/10", label: "Pending" };
    case "FAILED":
      return { color: "text-red-500", bg: "bg-red-500/10", label: "Failed" };
    default:
      return { color: "text-muted-foreground", bg: "bg-muted", label: status };
  }
}

function rMultipleColor(r?: string): string {
  if (!r) return "text-muted-foreground";
  const n = parseFloat(r);
  if (n > 0) return "text-emerald-500";
  if (n < 0) return "text-red-500";
  return "text-muted-foreground";
}

function formatR(r?: string): string {
  if (!r) return "—";
  const n = parseFloat(r);
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}R`;
}

function formatPct(val?: string): string {
  if (!val) return "—";
  const n = parseFloat(val);
  return `${n >= 0 ? "+" : ""}${(n * 100).toFixed(1)}%`;
}

/* ── Intelligence Dashboard ──────────────────────────────────── */

function IntelligenceDashboard({ stats }: { stats: SettlementStats }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {/* Trades Reflected */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Trades Reflected
        </p>
        <p className="text-2xl font-bold tabular-nums">{stats.settled}</p>
        {stats.pending > 0 && (
          <p className="text-[10px] text-amber-500">
            {stats.pending} pending
          </p>
        )}
      </Card>

      {/* Win Rate */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Win Rate
        </p>
        <p
          className={cn(
            "text-2xl font-bold tabular-nums",
            stats.winRate >= 50 ? "text-emerald-500" : "text-red-500"
          )}
        >
          {stats.winRate.toFixed(0)}%
        </p>
        <p className="text-[10px] text-muted-foreground">
          of settled trades
        </p>
      </Card>

      {/* Avg R-Multiple */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Avg R-Multiple
        </p>
        <p
          className={cn(
            "text-2xl font-bold tabular-nums",
            stats.avgR >= 0 ? "text-emerald-500" : "text-red-500"
          )}
        >
          {stats.avgR >= 0 ? "+" : ""}
          {stats.avgR.toFixed(2)}R
        </p>
      </Card>

      {/* Thesis Accuracy */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Thesis Accuracy
        </p>
        <p className="text-2xl font-bold tabular-nums">
          {stats.thesisAccuracy.toFixed(0)}%
        </p>
        <p className="text-[10px] text-muted-foreground">
          {stats.thesisBreakdown.confirmed} confirmed
        </p>
      </Card>

      {/* Avg Alpha */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Avg Alpha vs SPY
        </p>
        <p
          className={cn(
            "text-2xl font-bold tabular-nums",
            stats.avgAlpha >= 0 ? "text-emerald-500" : "text-red-500"
          )}
        >
          {stats.avgAlpha >= 0 ? "+" : ""}
          {(stats.avgAlpha * 100).toFixed(1)}%
        </p>
      </Card>

      {/* Learning Loop */}
      <Card className="p-4 space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Learning Loop
        </p>
        <div className="flex items-center gap-1.5">
          {stats.settled > 0 ? (
            <>
              <Activity className="h-4 w-4 text-accent" />
              <span className="text-sm font-bold text-accent">Active</span>
            </>
          ) : (
            <>
              <Clock className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-bold text-muted-foreground">
                Waiting
              </span>
            </>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground">
          {stats.total} total records
        </p>
      </Card>
    </div>
  );
}

/* ── Thesis Breakdown ────────────────────────────────────────── */

function ThesisBreakdown({
  breakdown,
  settled,
}: {
  breakdown: SettlementStats["thesisBreakdown"];
  settled: number;
}) {
  if (settled === 0) return null;

  const items = [
    { key: "CONFIRMED" as const, count: breakdown.confirmed, label: "Confirmed" },
    { key: "PARTIAL" as const, count: breakdown.partial, label: "Partial" },
    { key: "INVALIDATED" as const, count: breakdown.invalidated, label: "Invalidated" },
    { key: "INCONCLUSIVE" as const, count: breakdown.inconclusive, label: "Inconclusive" },
  ];

  return (
    <Card variant="glass" className="space-y-3">
      <div className="flex items-center gap-2">
        <Target className="h-4 w-4 text-accent" />
        <h3 className="text-sm font-bold">Thesis Outcomes</h3>
      </div>

      {/* Stacked bar */}
      <div className="flex h-3 overflow-hidden rounded-full bg-muted">
        {items.map((item) => {
          const pct = settled > 0 ? (item.count / settled) * 100 : 0;
          if (pct === 0) return null;
          const cfg = thesisOutcomeConfig(item.key);
          return (
            <div
              key={item.key}
              className={cn("h-full transition-all", cfg.bg)}
              style={{ width: `${pct}%` }}
              title={`${item.label}: ${item.count} (${pct.toFixed(0)}%)`}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4">
        {items.map((item) => {
          const cfg = thesisOutcomeConfig(item.key);
          const Icon = cfg.icon;
          const pct = settled > 0 ? (item.count / settled) * 100 : 0;
          return (
            <div key={item.key} className="flex items-center gap-1.5">
              <Icon className={cn("h-3.5 w-3.5", cfg.color)} />
              <span className="text-xs font-medium">{item.label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {item.count} ({pct.toFixed(0)}%)
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ── Setup Performance Matrix ────────────────────────────────── */

function SetupPerformance({
  breakdowns,
}: {
  breakdowns: SettlementStats["setupBreakdown"];
}) {
  if (breakdowns.length === 0) return null;

  return (
    <Card variant="glass" className="space-y-3">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-4 w-4 text-accent" />
        <h3 className="text-sm font-bold">Setup Performance</h3>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground">
                Setup
              </th>
              <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                Trades
              </th>
              <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                Win Rate
              </th>
              <th className="pb-2 pr-4 text-xs font-medium text-muted-foreground text-right">
                Avg R
              </th>
              <th className="pb-2 text-xs font-medium text-muted-foreground">
                Latest Lesson
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {breakdowns.map((s) => (
              <tr key={s.setup}>
                <td className="py-2.5 pr-4">
                  <span className="rounded-md bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">
                    {s.setup}
                  </span>
                </td>
                <td className="py-2.5 pr-4 text-right tabular-nums font-medium">
                  {s.trades}
                </td>
                <td
                  className={cn(
                    "py-2.5 pr-4 text-right tabular-nums font-medium",
                    s.winRate >= 50 ? "text-emerald-500" : "text-red-500"
                  )}
                >
                  {s.winRate.toFixed(0)}%
                </td>
                <td
                  className={cn(
                    "py-2.5 pr-4 text-right tabular-nums font-medium",
                    s.avgR >= 0 ? "text-emerald-500" : "text-red-500"
                  )}
                >
                  {s.avgR >= 0 ? "+" : ""}
                  {s.avgR.toFixed(2)}R
                </td>
                <td className="py-2.5 text-xs text-muted-foreground max-w-[300px] truncate">
                  {s.topLesson ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ── Lesson Library ──────────────────────────────────────────── */

function LessonLibrary({ reflections }: { reflections: TradeReflection[] }) {
  const lessons = reflections
    .filter((r) => r.status === "SETTLED" && r.lesson)
    .slice(0, 8);

  if (lessons.length === 0) return null;

  return (
    <Card variant="glass" className="space-y-3">
      <div className="flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-amber-500" />
        <h3 className="text-sm font-bold">Lesson Library</h3>
        <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
          {lessons.length} lessons
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {lessons.map((r) => {
          const outcomeConfig = thesisOutcomeConfig(r.thesisOutcome);
          const Icon = outcomeConfig.icon;
          return (
            <div
              key={r.id}
              className={cn(
                "rounded-xl border p-3 space-y-2",
                outcomeConfig.border,
                outcomeConfig.bg
              )}
            >
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-foreground/10 px-1.5 py-0.5 text-[10px] font-bold">
                  {r.symbol}
                </span>
                {r.setupType && (
                  <span className="text-[10px] text-muted-foreground">
                    {r.setupType}
                  </span>
                )}
                <span
                  className={cn(
                    "ml-auto flex items-center gap-1 text-[10px] font-semibold",
                    outcomeConfig.color
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {outcomeConfig.label}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-foreground/80">
                {r.lesson}
              </p>
              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className={cn("font-bold tabular-nums", rMultipleColor(r.rMultiple))}>
                  {formatR(r.rMultiple)}
                </span>
                <span>·</span>
                <span>{r.tradeDate}</span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ── Pending Settlement Banner ───────────────────────────────── */

function PendingBanner({
  count,
  failedCount,
}: {
  count: number;
  failedCount: number;
}) {
  const { trigger, isMutating } = useTriggerSettlement();

  if (count === 0 && failedCount === 0) return null;

  return (
    <Card className="border-amber-500/30 bg-amber-500/5 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-full bg-amber-500/10 p-2">
          <Clock className="h-4 w-4 text-amber-500" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-bold">
            {count > 0 && `${count} trade${count > 1 ? "s" : ""} awaiting reflection`}
            {count > 0 && failedCount > 0 && " · "}
            {failedCount > 0 && (
              <span className="text-red-500">
                {failedCount} failed
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            The agent will analyze each closed trade and write a reflection with
            thesis outcome and lesson.
          </p>
        </div>
        <button
          onClick={() => trigger()}
          disabled={isMutating}
          className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-500 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
        >
          {isMutating ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          Run Settlement
        </button>
      </div>
    </Card>
  );
}

/* ── Reflection Card ─────────────────────────────────────────── */

function ReflectionCard({ reflection }: { reflection: TradeReflection }) {
  const [expanded, setExpanded] = useState(false);
  const outcome = thesisOutcomeConfig(reflection.thesisOutcome);
  const OutcomeIcon = outcome.icon;
  const rVal = parseFloat(reflection.rMultiple ?? "0");
  const isWinner = rVal > 0;
  const status = statusConfig(reflection.status);

  return (
    <Card className="overflow-hidden p-0">
      {/* Left border indicator */}
      <div className="flex">
        <div
          className={cn(
            "w-1 shrink-0",
            reflection.status === "SETTLED"
              ? isWinner
                ? "bg-emerald-500"
                : "bg-red-500"
              : reflection.status === "PENDING"
                ? "bg-amber-500"
                : "bg-red-500/50"
          )}
        />
        <div className="flex-1">
          {/* Header */}
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/50"
          >
            {expanded ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}

            {/* Symbol + Date */}
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="text-base font-bold">{reflection.symbol}</span>
              {reflection.setupType && (
                <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                  {reflection.setupType}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Calendar className="h-3 w-3" />
                {reflection.tradeDate}
              </span>
              {reflection.holdingDays && (
                <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
                  <Timer className="h-3 w-3" />
                  {reflection.holdingDays}d
                </span>
              )}
            </div>

            {/* Status badge for non-settled */}
            {reflection.status !== "SETTLED" && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  status.bg,
                  status.color
                )}
              >
                {status.label}
              </span>
            )}

            {/* R-Multiple badge */}
            {reflection.rMultiple && (
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
                  isWinner
                    ? "bg-emerald-500/10 text-emerald-500"
                    : "bg-red-500/10 text-red-500"
                )}
              >
                {formatR(reflection.rMultiple)}
              </span>
            )}

            {/* Thesis outcome (settled only) */}
            {reflection.status === "SETTLED" && reflection.thesisOutcome && (
              <span
                className={cn(
                  "flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  outcome.bg,
                  outcome.color
                )}
              >
                <OutcomeIcon className="h-3 w-3" />
                {outcome.label}
              </span>
            )}
          </button>

          {/* Expanded content */}
          {expanded && (
            <div className="animate-in slide-in-from-top-2 space-y-4 border-t border-border px-4 pb-4 pt-3 duration-200">
              {/* Trade metrics grid */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-5">
                {reflection.entryPrice && (
                  <div>
                    <span className="text-[10px] font-medium uppercase text-muted-foreground">
                      Entry
                    </span>
                    <p className="font-medium tabular-nums">
                      {formatCurrency(parseFloat(reflection.entryPrice))}
                    </p>
                  </div>
                )}
                {reflection.exitPrice && (
                  <div>
                    <span className="text-[10px] font-medium uppercase text-muted-foreground">
                      Exit
                    </span>
                    <p className="font-medium tabular-nums">
                      {formatCurrency(parseFloat(reflection.exitPrice))}
                    </p>
                  </div>
                )}
                <div>
                  <span className="text-[10px] font-medium uppercase text-muted-foreground">
                    Return
                  </span>
                  <p
                    className={cn(
                      "flex items-center gap-1 font-medium tabular-nums",
                      rMultipleColor(reflection.rawReturn)
                    )}
                  >
                    {parseFloat(reflection.rawReturn ?? "0") >= 0 ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    {formatPct(reflection.rawReturn)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-medium uppercase text-muted-foreground">
                    Alpha vs SPY
                  </span>
                  <p
                    className={cn(
                      "font-medium tabular-nums",
                      rMultipleColor(reflection.alphaReturn)
                    )}
                  >
                    {formatPct(reflection.alphaReturn)}
                  </p>
                </div>
                {reflection.exitReason && (
                  <div>
                    <span className="text-[10px] font-medium uppercase text-muted-foreground">
                      Exit Reason
                    </span>
                    <p className="text-xs font-medium">
                      {reflection.exitReason}
                    </p>
                  </div>
                )}
              </div>

              {/* Original thesis */}
              {reflection.originalThesis && (
                <div>
                  <h4 className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    <Target className="h-3 w-3" />
                    Original Thesis
                  </h4>
                  <p className="text-sm leading-relaxed text-foreground/80">
                    {reflection.originalThesis}
                  </p>
                </div>
              )}

              {/* AI Reflection */}
              {reflection.reflection && (
                <div className="rounded-xl border border-accent/20 bg-accent/5 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Brain className="h-4 w-4 text-accent" />
                    <h4 className="text-sm font-bold text-accent">
                      AI Reflection
                    </h4>
                  </div>
                  <p className="text-sm italic leading-relaxed text-foreground/80">
                    &ldquo;{reflection.reflection}&rdquo;
                  </p>
                </div>
              )}

              {/* Lesson */}
              {reflection.lesson && (
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-amber-500" />
                    <h4 className="text-sm font-bold text-amber-500">
                      Lesson for Future Trades
                    </h4>
                  </div>
                  <p className="text-sm leading-relaxed text-foreground/80">
                    {reflection.lesson}
                  </p>
                </div>
              )}

              {/* Pending / Failed state */}
              {reflection.status === "PENDING" && (
                <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
                  <div>
                    <p className="text-sm font-bold text-amber-500">
                      Awaiting Agent Reflection
                    </p>
                    <p className="text-xs text-muted-foreground">
                      The agent will analyze the trade outcome and write a
                      reflection during the next settlement cycle.
                    </p>
                  </div>
                </div>
              )}

              {reflection.status === "FAILED" && (
                <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <XCircle className="h-4 w-4 text-red-500" />
                  <div>
                    <p className="text-sm font-bold text-red-500">
                      Reflection Failed
                    </p>
                    <p className="text-xs text-muted-foreground">
                      The agent could not write a valid reflection. Use the
                      &quot;Run Settlement&quot; button to retry.
                    </p>
                  </div>
                </div>
              )}

              {/* Conviction at entry */}
              {reflection.convictionAtEntry && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Zap className="h-3 w-3" />
                  Conviction at entry:{" "}
                  <span className="font-medium text-foreground">
                    {reflection.convictionAtEntry}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ── Filter Bar ──────────────────────────────────────────────── */

function FilterBar({
  thesisFilter,
  setThesisFilter,
  statusFilter,
  setStatusFilter,
  symbolFilter,
  setSymbolFilter,
}: {
  thesisFilter: ThesisFilter;
  setThesisFilter: (f: ThesisFilter) => void;
  statusFilter: StatusFilter;
  setStatusFilter: (f: StatusFilter) => void;
  symbolFilter: string;
  setSymbolFilter: (s: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Filter className="h-3.5 w-3.5" />
        <span className="font-medium">Filters:</span>
      </div>

      {/* Status pills */}
      <div className="flex items-center rounded-lg bg-muted/50 p-0.5">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-medium transition-all",
              statusFilter === s
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {s === "ALL" ? "All" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Thesis pills */}
      <div className="flex items-center rounded-lg bg-muted/50 p-0.5">
        {THESIS_OUTCOMES.map((t) => {
          const cfg = t === "ALL" ? null : thesisOutcomeConfig(t);
          return (
            <button
              key={t}
              onClick={() => setThesisFilter(t)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-all",
                thesisFilter === t
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t === "ALL" ? "All" : cfg?.label}
            </button>
          );
        })}
      </div>

      {/* Symbol search */}
      <input
        type="text"
        placeholder="Filter symbol..."
        value={symbolFilter}
        onChange={(e) => setSymbolFilter(e.target.value.toUpperCase())}
        className="h-7 w-24 rounded-md border border-border bg-background px-2 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
      />
    </div>
  );
}

/* ── Loading Skeleton ────────────────────────────────────────── */

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="p-4 space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
          </Card>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="p-4 space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-full rounded-full" />
          <div className="flex gap-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-16" />
          </div>
        </Card>
        <Card className="p-4 space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-20 w-full" />
        </Card>
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-4 w-20" />
            <div className="flex-1" />
            <Skeleton className="h-5 w-12 rounded-full" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ── Empty State ─────────────────────────────────────────────── */

function ReflectionsEmptyState() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Trade Reflections</h1>
        <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
          Memory &amp; Learning
        </span>
      </div>

      <EmptyState
        icon={Brain}
        title="The learning loop awaits"
        description="After trades close, the system automatically reflects on each outcome — was the thesis correct? What alpha was generated? Each reflection produces a concrete lesson that improves future analysis."
        actionLabel="View Positions"
        actionHref="/positions"
        secondaryLabel="Run Analysis"
        secondaryHref="/analysis"
        mood="info"
      />

      {/* How it works */}
      <Card variant="glass" className="space-y-4">
        <h3 className="text-sm font-bold">
          How the Trade Learning Loop Works
        </h3>
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-emerald-500/10 p-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
              </div>
              <h4 className="text-sm font-semibold">1. Trade Closes</h4>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Position closes via stop, target, or time stop. R-multiple and
              alpha vs SPY are computed automatically.
            </p>
          </div>
          <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-accent/10 p-2">
                <Brain className="h-4 w-4 text-accent" />
              </div>
              <h4 className="text-sm font-semibold">2. Agent Reflects</h4>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              The AI writes a 2-4 sentence reflection covering what worked, what
              didn&apos;t, and whether the thesis was confirmed.
            </p>
          </div>
          <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-amber-500/10 p-2">
                <Lightbulb className="h-4 w-4 text-amber-500" />
              </div>
              <h4 className="text-sm font-semibold">3. Lesson Extracted</h4>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Each reflection produces a concrete, reusable lesson — specific to
              the setup type, sector, or pattern.
            </p>
          </div>
          <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-blue-500/10 p-2">
                <Zap className="h-4 w-4 text-blue-500" />
              </div>
              <h4 className="text-sm font-semibold">4. Loop Closes</h4>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Lessons are injected into future analyses for the same or similar
              tickers, making each analysis smarter than the last.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ── Main Page Inner ─────────────────────────────────────────── */

function ReflectionsPageInner() {
  const searchParams = useSearchParams();
  const initialSymbol = searchParams.get("symbol") ?? "";

  const { data, error, isLoading } = useReflections({ limit: 100 });
  const {
    data: stats,
    isLoading: statsLoading,
  } = useSettlementStats();

  const [thesisFilter, setThesisFilter] = useState<ThesisFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [symbolFilter, setSymbolFilter] = useState(initialSymbol);

  if (isLoading || statsLoading) return <LoadingSkeleton />;

  const reflections = data?.reflections ?? [];

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Reflections</h1>
        <EmptyState
          icon={Brain}
          title="Failed to load reflections"
          description={
            error.message ?? "An error occurred"
          }
        />
      </div>
    );
  }

  if (reflections.length === 0 && (!stats || stats.total === 0)) {
    return <ReflectionsEmptyState />;
  }

  // Apply filters
  let filtered = reflections;
  if (statusFilter !== "ALL") {
    filtered = filtered.filter((r) => r.status === statusFilter);
  }
  if (thesisFilter !== "ALL") {
    filtered = filtered.filter(
      (r) => r.thesisOutcome?.toUpperCase() === thesisFilter
    );
  }
  if (symbolFilter) {
    filtered = filtered.filter((r) =>
      r.symbol.includes(symbolFilter.toUpperCase())
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Trade Reflections</h1>
        <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
          Memory &amp; Learning
        </span>
      </div>

      {/* Intelligence Dashboard */}
      {stats && <IntelligenceDashboard stats={stats} />}

      {/* Pending banner */}
      {stats && (stats.pending > 0 || stats.failed > 0) && (
        <PendingBanner count={stats.pending} failedCount={stats.failed} />
      )}

      {/* Two-column: Thesis + Setup Performance */}
      {stats && stats.settled > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <ThesisBreakdown
            breakdown={stats.thesisBreakdown}
            settled={stats.settled}
          />
          <SetupPerformance breakdowns={stats.setupBreakdown} />
        </div>
      )}

      {/* Lesson Library */}
      <LessonLibrary reflections={reflections} />

      {/* Filter bar */}
      <FilterBar
        thesisFilter={thesisFilter}
        setThesisFilter={setThesisFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        symbolFilter={symbolFilter}
        setSymbolFilter={setSymbolFilter}
      />

      {/* Reflection Timeline */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted-foreground">
          <Brain className="h-4 w-4" />
          Reflection Timeline
          <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold tabular-nums">
            {filtered.length}
          </span>
        </h2>

        {filtered.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-sm text-muted-foreground">
              No reflections match the current filters.
            </p>
          </Card>
        ) : (
          filtered.map((r) => (
            <ReflectionCard key={r.id} reflection={r} />
          ))
        )}
      </div>
    </div>
  );
}

/* ── Page Wrapper ────────────────────────────────────────────── */

function PageSkeleton() {
  return <LoadingSkeleton />;
}

export default function ReflectionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReflectionsPageInner />
    </Suspense>
  );
}
