"use client";

import { Clock } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { formatRatingWordmark, getConviction } from "./conviction";
import { rewardToRisk, type AnalysisEntry } from "./phases";

export function BriefVerdict({
  entry,
  fromDiscover,
}: {
  entry: AnalysisEntry;
  fromDiscover?: boolean;
}) {
  const conviction = getConviction(entry.convictionRating);
  const rr = rewardToRisk(entry);
  const thesis =
    entry.debateSummary?.replace(/^["']|["']$/g, "") ||
    entry.rationale?.replace(/^["']|["']$/g, "");
  const wordmark = formatRatingWordmark(entry.convictionRating);
  const sector = entry.instrumentIdentity?.sector ?? entry.instrumentIdentity?.industry;
  const failed = (entry.runStatus ?? "").toUpperCase() === "FAILED";
  const cancelled = (entry.runStatus ?? "").toUpperCase() === "CANCELLED";
  const ageMs = Date.now() - new Date(entry.createdAt).getTime();
  const ageHrs = Math.floor(ageMs / 3_600_000);
  const ageLabel =
    ageHrs < 1
      ? `${Math.max(1, Math.floor(ageMs / 60_000))}m ago`
      : ageHrs < 48
        ? `${ageHrs}h ago`
        : `${Math.floor(ageHrs / 24)}d ago`;

  if (failed || cancelled) {
    return (
      <section className="analysis-decision analysis-decision--failed">
        <div className="analysis-decision__identity">
          <p className="analysis-decision__symbol">{entry.symbol}</p>
          <p className="analysis-decision__wordmark text-loss">
            {cancelled ? "CANCELLED" : "FAILED"}
          </p>
        </div>
        <p className="analysis-decision__thesis">
          {entry.errorMessage ||
            "This run did not finish with a conviction. Retry when ready."}
        </p>
      </section>
    );
  }

  return (
    <section className={cn("analysis-decision", conviction.bg)}>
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
        </div>
      </div>

      {thesis ? (
        <p className="analysis-decision__thesis">{thesis}</p>
      ) : (
        <p className="analysis-decision__thesis analysis-decision__thesis--muted">
          Thesis appears when the brief completes.
        </p>
      )}

      <div className="analysis-decision__levels" aria-label="Suggested levels">
        <div className="analysis-decision__level">
          <span className="analysis-decision__level-label">Entry</span>
          <span className="analysis-decision__level-value">
            {formatCurrency(entry.entryPrice)}
          </span>
        </div>
        <div className="analysis-decision__level">
          <span className="analysis-decision__level-label">Stop</span>
          <span className="analysis-decision__level-value text-loss">
            {formatCurrency(entry.stopPrice)}
          </span>
        </div>
        <div className="analysis-decision__level">
          <span className="analysis-decision__level-label">Target</span>
          <span className="analysis-decision__level-value">
            {formatCurrency(entry.targetPrice)}
          </span>
        </div>
        {rr && (
          <div className="analysis-decision__level">
            <span className="analysis-decision__level-label">R:R</span>
            <span className="analysis-decision__level-value">{rr}:1</span>
          </div>
        )}
      </div>
      <p className="analysis-decision__disclaimer">Suggested levels — not risk-checked</p>
    </section>
  );
}
