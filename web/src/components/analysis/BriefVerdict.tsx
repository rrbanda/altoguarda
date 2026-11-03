"use client";

import { Clock } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import { formatRatingWordmark, getConviction } from "./conviction";
import { rewardToRisk, type AnalysisEntry } from "./phases";

export function BriefVerdict({ entry }: { entry: AnalysisEntry }) {
  const conviction = getConviction(entry.convictionRating);
  const rr = rewardToRisk(entry);
  const thesis =
    entry.debateSummary?.replace(/^["']|["']$/g, "") ||
    entry.rationale?.replace(/^["']|["']$/g, "");
  const wordmark = formatRatingWordmark(entry.convictionRating);
  const sector = entry.instrumentIdentity?.sector ?? entry.instrumentIdentity?.industry;
  const failed = (entry.runStatus ?? "").toUpperCase() === "FAILED";
  const cancelled = (entry.runStatus ?? "").toUpperCase() === "CANCELLED";

  if (failed || cancelled) {
    return (
      <section className="analysis-verdict-band analysis-verdict-band--failed">
        <p className="analysis-verdict-band__wordmark text-loss">
          {cancelled ? "CANCELLED" : "FAILED"}
        </p>
        <p className="analysis-verdict-band__thesis text-muted-foreground">
          {entry.errorMessage ||
            "This run did not finish with a conviction. Retry when ready."}
        </p>
        <div className="mt-3">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
        </div>
      </section>
    );
  }

  return (
    <section className={cn("analysis-verdict-band", conviction.bg)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className={cn("analysis-verdict-band__wordmark", conviction.text)}>{wordmark}</p>
          {(entry.companyName || sector) && (
            <p className="mt-2 text-sm text-muted-foreground">
              {entry.companyName && (
                <span className="font-medium text-foreground/80">{entry.companyName}</span>
              )}
              {entry.companyName && sector && <span> · </span>}
              {sector && <span>{sector}</span>}
              {entry.timeHorizon && (
                <>
                  <span> · </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {entry.timeHorizon}
                  </span>
                </>
              )}
            </p>
          )}
          {thesis ? (
            <p className="analysis-verdict-band__thesis">{thesis}</p>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Thesis will appear here when the brief completes.
            </p>
          )}

          <div className="analysis-verdict-band__levels">
            <span className="text-sm text-muted-foreground">
              Entry{" "}
              <span className="analysis-verdict-band__level-value text-foreground">
                {formatCurrency(entry.entryPrice)}
              </span>
            </span>
            <span className="text-sm text-muted-foreground">
              Stop{" "}
              <span className="analysis-verdict-band__level-value text-loss">
                {formatCurrency(entry.stopPrice)}
              </span>
            </span>
            <span className="text-sm text-muted-foreground">
              Target{" "}
              <span className="analysis-verdict-band__level-value text-foreground">
                {formatCurrency(entry.targetPrice)}
              </span>
            </span>
            {rr && (
              <span className="text-sm text-muted-foreground">
                R:R{" "}
                <span className="analysis-verdict-band__level-value text-foreground">
                  {rr}:1
                </span>
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Suggested levels — not risk-checked
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right shrink-0">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
          {entry.confidence && (
            <span className="text-[11px] text-muted-foreground">
              {entry.confidence} confidence
            </span>
          )}
          {entry.instrumentIdentity?.exchange && (
            <span className="text-[10px] text-muted-foreground">
              {entry.instrumentIdentity.exchange}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
