"use client";

import { Clock, CalendarClock, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { cn, formatCurrency } from "@/lib/utils";
import { formatRatingWordmark, getConviction } from "./conviction";
import { rewardToRisk, type AnalysisEntry } from "./phases";

interface ExtendedEntry extends AnalysisEntry {
  nextEarningsDate?: string | null;
  positionSizing?: string | null;
  conditions_to_monitor?: string | null;
  strategyAtTrigger?: string | null;
}

function EarningsBadge({ dateStr }: { dateStr: string }) {
  const earningsDate = new Date(dateStr);
  const daysUntil = Math.ceil((earningsDate.getTime() - Date.now()) / 86_400_000);
  if (daysUntil < 0 || daysUntil > 30) return null;
  const label = earningsDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-400 ring-1 ring-amber-500/25">
      <CalendarClock className="h-3 w-3" />
      Earnings {label}
      {daysUntil <= 7 && <AlertTriangle className="h-3 w-3 text-amber-300" />}
    </span>
  );
}

export function BriefTradePlan({ entry: rawEntry }: { entry: AnalysisEntry }) {
  const entry = rawEntry as ExtendedEntry;
  const rr = rewardToRisk(entry);
  return <TradePlanCard entry={entry} rr={rr} />;
}

export function BriefConditions({ entry: rawEntry }: { entry: AnalysisEntry }) {
  const entry = rawEntry as ExtendedEntry;
  if (!entry.conditions_to_monitor) {
    return (
      <div className="analysis-evidence-empty">
        <p className="text-[0.9375rem] text-muted-foreground">
          No conditions to monitor for this analysis.
        </p>
      </div>
    );
  }
  return (
    <div className="analysis-decision__conditions">
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        Conditions to monitor
      </span>
      <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-foreground/80">
        {entry.conditions_to_monitor}
      </p>
    </div>
  );
}

function TradePlanCard({
  entry,
  rr,
}: {
  entry: ExtendedEntry;
  rr: string | null;
}) {
  const hasLevels = entry.entryPrice || entry.stopPrice || entry.targetPrice;
  const isWait = (entry.convictionRating ?? "").toUpperCase() === "WAIT";
  const isHold = (entry.convictionRating ?? "").toUpperCase() === "HOLD";
  const notEstablished = isWait || isHold || !hasLevels;

  return (
    <div className="analysis-decision__trade-plan">
      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3 block">
        Trade Plan
      </span>
      <div className="grid grid-cols-2 gap-x-5 gap-y-2.5 text-[0.9375rem]">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Entry</span>
          <span className="font-mono font-semibold tabular-nums">
            {entry.entryPrice ? formatCurrency(entry.entryPrice) : "Not established"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Stop</span>
          <span className={cn("font-mono font-semibold tabular-nums", entry.stopPrice && "text-loss")}>
            {entry.stopPrice ? formatCurrency(entry.stopPrice) : "Not established"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Target</span>
          <span className={cn("font-mono font-semibold tabular-nums", entry.targetPrice && "text-profit")}>
            {entry.targetPrice ? formatCurrency(entry.targetPrice) : "Not established"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">R:R</span>
          <span className="font-mono font-semibold tabular-nums">{rr ? `${rr}:1` : "—"}</span>
        </div>
      </div>
      {entry.positionSizing && (
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{entry.positionSizing}</p>
      )}
      {notEstablished && !entry.positionSizing && (
        <p className="mt-3 text-sm text-muted-foreground italic leading-relaxed">
          Position sizing not calculated until entry and invalidation levels exist.
        </p>
      )}
    </div>
  );
}

export function BriefVerdict({
  entry: rawEntry,
  fromDiscover,
  children,
}: {
  entry: AnalysisEntry;
  fromDiscover?: boolean;
  children?: React.ReactNode;
}) {
  const entry = rawEntry as ExtendedEntry;
  const conviction = getConviction(entry.convictionRating);
  const thesis =
    entry.debateSummary?.replace(/^["']|["']$/g, "") ||
    entry.rationale?.replace(/^["']|["']$/g, "");
  const wordmark = formatRatingWordmark(entry.convictionRating);
  const sector = entry.instrumentIdentity?.sector ?? entry.instrumentIdentity?.industry;
  const failed = (entry.runStatus ?? "").toUpperCase() === "FAILED";
  const cancelled = (entry.runStatus ?? "").toUpperCase() === "CANCELED";
  const ageMs = Date.now() - new Date(entry.createdAt).getTime();
  const ageHrs = Math.floor(ageMs / 3_600_000);
  const ageLabel =
    ageHrs < 1
      ? `${Math.max(1, Math.floor(ageMs / 60_000))}m ago`
      : ageHrs < 48
        ? `${ageHrs}h ago`
        : `${Math.floor(ageHrs / 24)}d ago`;

  const isIncomplete = (entry.convictionRating ?? "").toUpperCase() === "INCOMPLETE";

  if (failed || cancelled) {
    return (
      <section className="analysis-decision analysis-decision--failed">
        <div className="analysis-decision__identity">
          <p className="analysis-decision__symbol">{entry.symbol}</p>
          <p className="analysis-decision__wordmark text-loss">
            {cancelled ? "CANCELED" : "FAILED"}
          </p>
        </div>
        <p className="analysis-decision__thesis">
          {entry.errorMessage ||
            "This run did not finish with a conviction. Retry when ready."}
        </p>
      </section>
    );
  }

  if (isIncomplete) {
    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className={cn("analysis-decision", conviction.bg)}
      >
        <div className="analysis-decision__identity">
          <div className="analysis-decision__symbol-row">
            <p className="analysis-decision__symbol">{entry.symbol}</p>
          </div>
          <p className={cn("analysis-decision__wordmark", conviction.text)}>
            {wordmark}
          </p>
        </div>
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 mt-2">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span className="text-sm font-semibold text-amber-400">Decision Gated</span>
          </div>
          <p className="text-sm text-foreground/70">
            {entry.errorMessage ||
              "An actionable verdict was issued but the risk panel did not complete. The decision has been held back until all risk perspectives (aggressive, conservative, neutral) reach consensus. Re-run the analysis to retry."}
          </p>
        </div>
      </motion.section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={cn("analysis-decision", conviction.bg, conviction.glow)}
    >
      <div className="analysis-decision__top">
        <div className="analysis-decision__identity">
          <div className="analysis-decision__symbol-row">
            <p className="analysis-decision__symbol">{entry.symbol}</p>
            <span
              className={cn(
                "analysis-decision__source",
                fromDiscover ? "analysis-decision__source--discover" : ""
              )}
            >
              {fromDiscover ? "Discover" : "Manual"}
            </span>
            {entry.setupType && (
              <span className="analysis-decision__source">{entry.setupType}</span>
            )}
            {entry.strategyAtTrigger && (
              <span className="analysis-decision__source">
                {entry.strategyAtTrigger.replace(/_/g, " ")}
              </span>
            )}
          </div>
          <p className={cn("analysis-decision__wordmark", conviction.text)}>{wordmark}</p>
          {(entry.companyName || sector) && (
            <p className="analysis-decision__company">
              {entry.companyName}
              {entry.companyName && sector ? " · " : ""}
              {sector}
              {entry.timeHorizon ? ` · ${entry.timeHorizon}` : ""}
            </p>
          )}
        </div>
        <div className="analysis-decision__aside">
          <span className="analysis-decision__age">
            <Clock className="h-3 w-3" />
            {ageLabel}
          </span>
          {entry.confidence && (
            <span className="analysis-decision__confidence">{entry.confidence}</span>
          )}
          {children}
        </div>
      </div>

      {thesis ? (
        <p className="analysis-decision__thesis">{thesis}</p>
      ) : (
        <p className="analysis-decision__thesis analysis-decision__thesis--muted">
          Thesis appears when the brief completes.
        </p>
      )}

      {entry.nextEarningsDate && <EarningsBadge dateStr={entry.nextEarningsDate} />}
    </motion.section>
  );
}
