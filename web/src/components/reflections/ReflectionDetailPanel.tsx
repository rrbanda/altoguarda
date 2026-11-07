"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Brain,
  Lightbulb,
  Target,
  Zap,
  Calendar,
  Timer,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import type { TradeReflection } from "@/lib/hooks/use-reflections";
import {
  thesisOutcomeConfig,
  statusConfig,
  rMultipleColor,
  formatR,
  formatReflectionPct,
} from "./helpers";

type Tab = "reflection" | "facts" | "links";

interface Props {
  reflection: TradeReflection;
  onBack: () => void;
}

export function ReflectionDetailPanel({ reflection, onBack }: Props) {
  const [tab, setTab] = useState<Tab>("reflection");
  const outcome = thesisOutcomeConfig(reflection.thesisOutcome);
  const OutcomeIcon = outcome.icon;
  const rVal = parseFloat(reflection.rMultiple ?? "0");
  const isWinner = rVal > 0;
  const status = statusConfig(reflection.status);

  const r = reflection as TradeReflection & {
    entryDate?: string;
    exitDate?: string;
    benchmarkReturn?: string;
    settledAt?: string;
    retryCount?: number;
    failedReason?: string;
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "reflection", label: "Reflection" },
    { key: "facts", label: "Trade Facts" },
    { key: "links", label: "Links" },
  ];

  return (
    <div className="space-y-4 p-4">
      {/* Back button */}
      <button
        onClick={onBack}
        className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to dashboard
      </button>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <h2 className="text-2xl font-bold">{reflection.symbol}</h2>
          {reflection.setupType && (
            <span className="rounded-md bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent">
              {reflection.setupType}
            </span>
          )}
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              status.bg,
              status.color
            )}
          >
            {status.label}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <span
            className={cn(
              "text-3xl font-bold tabular-nums",
              isWinner ? "text-emerald-500" : "text-red-500"
            )}
          >
            {formatR(reflection.rMultiple)}
          </span>

          {reflection.status === "SETTLED" && reflection.thesisOutcome && (
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
                outcome.bg,
                outcome.color
              )}
            >
              <OutcomeIcon className="h-4 w-4" />
              {outcome.label}
            </span>
          )}

          <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Calendar className="h-3.5 w-3.5" />
            {r.entryDate && r.exitDate
              ? `${r.entryDate} → ${r.exitDate}`
              : reflection.tradeDate}
          </span>

          {reflection.holdingDays && (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Timer className="h-3.5 w-3.5" />
              {reflection.holdingDays}d
            </span>
          )}
        </div>
      </div>

      {/* Tab buttons */}
      <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-0.5 w-fit">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              tab === t.key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === "reflection" && (
        <div className="space-y-4">
          {/* Original thesis */}
          {reflection.originalThesis && (
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                <Target className="h-3 w-3" />
                Original Thesis
              </h4>
              <blockquote className="border-l-2 border-border pl-4 text-sm leading-relaxed text-foreground/80 italic">
                {reflection.originalThesis}
              </blockquote>
            </div>
          )}

          {/* AI Reflection */}
          {reflection.reflection && (
            <div className="rounded-xl border border-accent/20 bg-accent/5 p-5">
              <div className="mb-3 flex items-center gap-2">
                <Brain className="h-4 w-4 text-accent" />
                <h4 className="text-sm font-bold text-accent">AI Reflection</h4>
              </div>
              <p className="text-sm italic leading-relaxed text-foreground/80">
                &ldquo;{reflection.reflection}&rdquo;
              </p>
            </div>
          )}

          {/* Thesis outcome */}
          {reflection.thesisOutcome && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Thesis Outcome:
              </span>
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  outcome.bg,
                  outcome.color
                )}
              >
                <OutcomeIcon className="h-3 w-3" />
                {outcome.label}
              </span>
            </div>
          )}

          {/* Lesson */}
          {reflection.lesson && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
              <div className="mb-3 flex items-center gap-2">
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
        </div>
      )}

      {tab === "facts" && (
        <div className="space-y-4">
          {/* Price info */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {reflection.entryPrice && (
              <div className="rounded-lg bg-muted/50 p-3">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Entry Price
                </span>
                <p className="text-lg font-bold tabular-nums">
                  {formatCurrency(parseFloat(reflection.entryPrice))}
                </p>
              </div>
            )}
            {reflection.exitPrice && (
              <div className="rounded-lg bg-muted/50 p-3">
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Exit Price
                </span>
                <p className="text-lg font-bold tabular-nums">
                  {formatCurrency(parseFloat(reflection.exitPrice))}
                </p>
              </div>
            )}
            <div className="rounded-lg bg-muted/50 p-3">
              <span className="text-[10px] font-medium uppercase text-muted-foreground">
                Raw Return
              </span>
              <p
                className={cn(
                  "flex items-center gap-1 text-lg font-bold tabular-nums",
                  rMultipleColor(reflection.rawReturn)
                )}
              >
                {parseFloat(reflection.rawReturn ?? "0") >= 0 ? (
                  <ArrowUpRight className="h-4 w-4" />
                ) : (
                  <ArrowDownRight className="h-4 w-4" />
                )}
                {formatReflectionPct(reflection.rawReturn)}
              </p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3">
              <span className="text-[10px] font-medium uppercase text-muted-foreground">
                R-Multiple
              </span>
              <p
                className={cn(
                  "text-lg font-bold tabular-nums",
                  rMultipleColor(reflection.rMultiple)
                )}
              >
                {formatR(reflection.rMultiple)}
              </p>
            </div>
          </div>

          {/* Alpha breakdown */}
          <div className="rounded-lg border border-border p-4 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Alpha Calculation
            </h4>
            <div className="flex items-center gap-3 text-sm tabular-nums">
              <span className={cn("font-medium", rMultipleColor(reflection.rawReturn))}>
                {formatReflectionPct(reflection.rawReturn)} raw
              </span>
              <span className="text-muted-foreground">−</span>
              <span className="text-muted-foreground">
                {formatReflectionPct(r.benchmarkReturn)} SPY
              </span>
              <span className="text-muted-foreground">=</span>
              <span className={cn("font-bold", rMultipleColor(reflection.alphaReturn))}>
                {formatReflectionPct(reflection.alphaReturn)} alpha
              </span>
            </div>
          </div>

          {/* Metadata grid */}
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {reflection.holdingDays && (
              <div>
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Holding Days
                </span>
                <p className="font-medium">{reflection.holdingDays} days</p>
              </div>
            )}
            {reflection.exitReason && (
              <div>
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Exit Reason
                </span>
                <p className="font-medium">{reflection.exitReason}</p>
              </div>
            )}
            {reflection.convictionAtEntry && (
              <div>
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Conviction at Entry
                </span>
                <p className="flex items-center gap-1 font-medium">
                  <Zap className="h-3 w-3 text-accent" />
                  {reflection.convictionAtEntry}
                </p>
              </div>
            )}
            {r.settledAt && (
              <div>
                <span className="text-[10px] font-medium uppercase text-muted-foreground">
                  Settled At
                </span>
                <p className="font-medium">
                  {new Date(r.settledAt).toLocaleString()}
                </p>
              </div>
            )}
            <div>
              <span className="text-[10px] font-medium uppercase text-muted-foreground">
                Created
              </span>
              <p className="font-medium">
                {new Date(reflection.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === "links" && (
        <div className="space-y-3">
          {reflection.positionId && (
            <a
              href={`/positions?id=${reflection.positionId}`}
              className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm font-medium hover:bg-muted/50 transition-colors"
            >
              <ExternalLink className="h-4 w-4 text-accent" />
              View Position #{reflection.positionId}
            </a>
          )}
          {reflection.proposalId && (
            <a
              href={`/proposals?id=${reflection.proposalId}`}
              className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm font-medium hover:bg-muted/50 transition-colors"
            >
              <ExternalLink className="h-4 w-4 text-accent" />
              View Proposal
            </a>
          )}
          {!reflection.positionId && !reflection.proposalId && (
            <p className="text-sm text-muted-foreground">
              No linked records available for this reflection.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
