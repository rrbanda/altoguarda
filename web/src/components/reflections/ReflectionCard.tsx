"use client";

import { useState } from "react";
import {
  Brain,
  Lightbulb,
  ChevronDown,
  ChevronRight,
  Calendar,
  Timer,
  Target,
  Zap,
  Loader2,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import type { TradeReflection } from "@/lib/hooks/use-reflections";
import {
  thesisOutcomeConfig,
  statusConfig,
  rMultipleColor,
  formatR,
  formatReflectionPct,
} from "./helpers";

interface Props {
  reflection: TradeReflection;
  onSelect?: (id: number) => void;
}

export function ReflectionCard({ reflection, onSelect }: Props) {
  const [expanded, setExpanded] = useState(false);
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

  return (
    <Card className="overflow-hidden p-0">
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
                    {formatReflectionPct(reflection.rawReturn)}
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
                    {formatReflectionPct(reflection.alphaReturn)}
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

              {/* Date range + benchmark */}
              {(r.entryDate || r.benchmarkReturn) && (
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  {r.entryDate && r.exitDate && (
                    <span>
                      {r.entryDate} → {r.exitDate}
                    </span>
                  )}
                  {r.benchmarkReturn && (
                    <span>
                      SPY: {formatReflectionPct(r.benchmarkReturn)}
                    </span>
                  )}
                  {r.settledAt && (
                    <span>
                      Settled: {new Date(r.settledAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              )}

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

              {/* Pending state */}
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

              {/* Failed state */}
              {reflection.status === "FAILED" && (
                <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                  <XCircle className="h-4 w-4 text-red-500" />
                  <div>
                    <p className="text-sm font-bold text-red-500">
                      Reflection Failed
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.failedReason
                        ? r.failedReason
                        : "The agent could not write a valid reflection. Use \"Run Settlement\" to retry."}
                    </p>
                    {r.retryCount != null && r.retryCount > 0 && (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        Retry attempts: {r.retryCount}/3
                      </p>
                    )}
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

              {/* Detail view button */}
              {onSelect && reflection.status === "SETTLED" && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(reflection.id);
                  }}
                  className="flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  View Detail
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
