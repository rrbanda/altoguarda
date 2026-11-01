"use client";

import { useState } from "react";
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
  BookOpen,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useReflections, type TradeReflection } from "@/lib/hooks/use-reflections";

/* ── Helpers ─────────────────────────────────────────────────── */

function thesisOutcomeConfig(outcome?: string) {
  switch (outcome?.toUpperCase()) {
    case "CONFIRMED":
      return { icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-500/10", label: "Thesis Confirmed" };
    case "PARTIAL":
      return { icon: HelpCircle, color: "text-amber-500", bg: "bg-amber-500/10", label: "Partially Confirmed" };
    case "INVALIDATED":
      return { icon: AlertCircle, color: "text-red-500", bg: "bg-red-500/10", label: "Thesis Invalidated" };
    case "INCONCLUSIVE":
      return { icon: Minus, color: "text-muted-foreground", bg: "bg-muted", label: "Inconclusive" };
    default:
      return { icon: HelpCircle, color: "text-muted-foreground", bg: "bg-muted", label: outcome ?? "Unknown" };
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

function formatPctValue(val?: string): string {
  if (!val) return "—";
  const n = parseFloat(val);
  return `${n >= 0 ? "+" : ""}${(n * 100).toFixed(1)}%`;
}

/* ── Stats Summary ───────────────────────────────────────────── */

function ReflectionStats({ reflections }: { reflections: TradeReflection[] }) {
  const settled = reflections.filter((r) => r.status === "SETTLED");
  const confirmed = settled.filter((r) => r.thesisOutcome === "CONFIRMED").length;
  const invalidated = settled.filter((r) => r.thesisOutcome === "INVALIDATED").length;
  const totalR = settled.reduce((sum, r) => sum + (r.rMultiple ? parseFloat(r.rMultiple) : 0), 0);
  const avgR = settled.length > 0 ? totalR / settled.length : 0;
  const winners = settled.filter((r) => r.rMultiple && parseFloat(r.rMultiple) > 0).length;
  const winRate = settled.length > 0 ? (winners / settled.length) * 100 : 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card className="p-4 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Trades Reflected</p>
        <p className="text-2xl font-bold tabular-nums">{settled.length}</p>
      </Card>
      <Card className="p-4 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Win Rate</p>
        <p className={cn("text-2xl font-bold tabular-nums", winRate >= 50 ? "text-emerald-500" : "text-red-500")}>
          {winRate.toFixed(0)}%
        </p>
      </Card>
      <Card className="p-4 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Avg R-Multiple</p>
        <p className={cn("text-2xl font-bold tabular-nums", avgR >= 0 ? "text-emerald-500" : "text-red-500")}>
          {avgR >= 0 ? "+" : ""}{avgR.toFixed(2)}R
        </p>
      </Card>
      <Card className="p-4 space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Thesis Accuracy</p>
        <p className="text-2xl font-bold tabular-nums">
          {settled.length > 0 ? ((confirmed / settled.length) * 100).toFixed(0) : "0"}%
        </p>
        <p className="text-[10px] text-muted-foreground">
          {confirmed} confirmed / {invalidated} invalidated
        </p>
      </Card>
    </div>
  );
}

/* ── Lesson Card (extracted key lessons) ─────────────────────── */

function LessonsSummary({ reflections }: { reflections: TradeReflection[] }) {
  const lessons = reflections
    .filter((r) => r.lesson)
    .slice(0, 5);

  if (lessons.length === 0) return null;

  return (
    <Card variant="glass" className="space-y-3">
      <div className="flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-amber-500" />
        <h3 className="text-sm font-bold">Key Lessons Learned</h3>
      </div>
      <div className="space-y-2">
        {lessons.map((r) => (
          <div key={r.id} className="flex items-start gap-2 rounded-lg bg-amber-500/5 p-3">
            <span className="mt-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
              {r.symbol}
            </span>
            <p className="text-sm leading-relaxed text-foreground/80">{r.lesson}</p>
          </div>
        ))}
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

  return (
    <Card className="overflow-hidden p-0">
      {/* Header — always visible */}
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
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Timer className="h-3 w-3" />
              {reflection.holdingDays}d
            </span>
          )}
        </div>

        {/* R-Multiple badge */}
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
            isWinner ? "bg-emerald-500/10 text-emerald-500" : "bg-red-500/10 text-red-500"
          )}
        >
          {formatR(reflection.rMultiple)}
        </span>

        {/* Thesis outcome */}
        <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold", outcome.bg, outcome.color)}>
          <OutcomeIcon className="h-3 w-3" />
          {outcome.label}
        </span>
      </button>

      {/* Expanded content */}
      {expanded && (
        <div className="animate-in slide-in-from-top-2 space-y-4 border-t border-border px-4 pb-4 pt-3 duration-200">
          {/* Trade metrics */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg bg-muted/50 p-3 text-sm sm:grid-cols-4">
            {reflection.entryPrice && (
              <div>
                <span className="text-xs text-muted-foreground">Entry</span>
                <p className="font-medium tabular-nums">{formatCurrency(parseFloat(reflection.entryPrice))}</p>
              </div>
            )}
            {reflection.exitPrice && (
              <div>
                <span className="text-xs text-muted-foreground">Exit</span>
                <p className="font-medium tabular-nums">{formatCurrency(parseFloat(reflection.exitPrice))}</p>
              </div>
            )}
            <div>
              <span className="text-xs text-muted-foreground">Return</span>
              <p className={cn("font-medium tabular-nums", rMultipleColor(reflection.rawReturn))}>
                {formatPctValue(reflection.rawReturn)}
              </p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Alpha vs SPY</span>
              <p className={cn("font-medium tabular-nums", rMultipleColor(reflection.alphaReturn))}>
                {formatPctValue(reflection.alphaReturn)}
              </p>
            </div>
          </div>

          {/* Original thesis */}
          {reflection.originalThesis && (
            <div>
              <h4 className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Target className="h-3 w-3" />
                Original Thesis
              </h4>
              <p className="text-sm leading-relaxed text-foreground/80">{reflection.originalThesis}</p>
            </div>
          )}

          {/* AI Reflection */}
          {reflection.reflection && (
            <div className="rounded-xl border border-accent/20 bg-accent/5 p-4">
              <div className="mb-2 flex items-center gap-2">
                <Brain className="h-4 w-4 text-accent" />
                <h4 className="text-sm font-bold text-accent">AI Reflection</h4>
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
                <h4 className="text-sm font-bold text-amber-500">Lesson for Future Trades</h4>
              </div>
              <p className="text-sm leading-relaxed text-foreground/80">{reflection.lesson}</p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ── Loading Skeleton ────────────────────────────────────────── */

function LoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="p-4 space-y-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
          </Card>
        ))}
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

/* ── Page ─────────────────────────────────────────────────────── */

export default function ReflectionsPage() {
  const { data, error, isLoading } = useReflections({ limit: 50 });

  if (isLoading) return <LoadingSkeleton />;

  const reflections = data?.reflections ?? [];

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Trade Reflections</h1>
        <EmptyState
          icon={Brain}
          title="Failed to load reflections"
          description={error.message ?? "An error occurred"}
        />
      </div>
    );
  }

  if (reflections.length === 0) {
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
          title="The agent is still learning"
          description="After each trade closes, the agent reflects on what happened — was the thesis correct? What alpha was generated? Each reflection produces a concrete lesson that improves future decisions."
          actionLabel="View Journal"
          actionHref="/journal"
          secondaryLabel="View Positions"
          secondaryHref="/positions"
          mood="info"
        />

        {/* Explain how it works */}
        <Card variant="glass" className="space-y-4">
          <h3 className="text-sm font-bold">How Trade Reflections Work</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-emerald-500/10 p-2">
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                </div>
                <h4 className="text-sm font-semibold">1. Trade Closes</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                When a position closes (stop hit, target hit, or time stop), realized P&L is computed against the initial thesis.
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
                The agent writes a 2-4 sentence reflection covering what worked, what didn&apos;t, and whether the thesis was confirmed.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border/50 bg-muted/30 p-4">
              <div className="flex items-center gap-2">
                <div className="rounded-full bg-amber-500/10 p-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                </div>
                <h4 className="text-sm font-semibold">3. Lesson Applied</h4>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Lessons are stored and fed into future analysis for the same or similar tickers, creating a feedback loop.
              </p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Trade Reflections</h1>
        <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
          Memory &amp; Learning
        </span>
      </div>

      {/* Stats */}
      <ReflectionStats reflections={reflections} />

      {/* Key lessons */}
      <LessonsSummary reflections={reflections} />

      {/* Timeline */}
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-muted-foreground uppercase tracking-wide">
          <BookOpen className="h-4 w-4" />
          Reflection Timeline
        </h2>
        {reflections.map((r) => (
          <ReflectionCard key={r.id} reflection={r} />
        ))}
      </div>
    </div>
  );
}
