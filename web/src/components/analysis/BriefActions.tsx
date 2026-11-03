"use client";

import Link from "next/link";
import { ArrowRight, Brain, Loader2, Trash2 } from "lucide-react";
import { convictionAllowsDraftPlan } from "@/lib/analysis/draft-plan-gate";
import type { TradingMode } from "@/types/trading";
import { DRAFT_PLAN_BUTTON_CLASS, formatRatingWordmark } from "./conviction";
import type { AnalysisEntry } from "./phases";

export function BriefActions({
  entry,
  onRerun,
  onDraft,
  onDelete,
  rerunDisabled,
  drafting,
  serverTradingMode,
}: {
  entry: AnalysisEntry;
  onRerun: () => void;
  onDraft: () => void | Promise<void>;
  onDelete: () => void;
  rerunDisabled?: boolean;
  drafting?: boolean;
  serverTradingMode: TradingMode;
}) {
  const allowsDraft = convictionAllowsDraftPlan(entry.convictionRating);
  const showDraft = allowsDraft && !entry.proposalId;
  const showPaperMuted =
    serverTradingMode === "PAPER" &&
    !!entry.convictionRating &&
    !allowsDraft &&
    !entry.proposalId;
  const showLiveBlocked =
    serverTradingMode === "LIVE" && !allowsDraft && !entry.proposalId;
  const discoverHref = `/discover?symbol=${encodeURIComponent(entry.symbol)}`;
  const blockedLabel = entry.convictionRating
    ? formatRatingWordmark(entry.convictionRating)
    : "pending or incomplete";

  return (
    <div className="analysis-actions space-y-2 animate-fade-up">
      <div className="flex flex-wrap items-center gap-2">
        {showDraft && (
          <button
            type="button"
            disabled={drafting}
            onClick={() => void onDraft()}
            className={DRAFT_PLAN_BUTTON_CLASS}
          >
            {drafting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            )}
            Draft plan
          </button>
        )}
        {showPaperMuted && (
          <span
            className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2 text-sm text-muted-foreground"
            title="Draft plan is available when conviction is Buy or Strong Buy"
          >
            Draft plan unavailable for {formatRatingWordmark(entry.convictionRating)}
          </span>
        )}
        {showLiveBlocked && (
          <span
            className="inline-flex max-w-xl flex-col gap-1 rounded-lg border border-live-mode/30 bg-live-mode/5 px-4 py-2.5 text-sm text-muted-foreground"
            role="status"
          >
            <span className="font-medium text-foreground/90">
              Draft plan blocked in LIVE mode
            </span>
            <span className="text-[12px] leading-relaxed">
              Conviction is {blockedLabel}. Only BUY or STRONG_BUY may draft a plan; HOLD,
              UNDERWEIGHT, SELL, and REVIEW cannot create proposals.
            </span>
          </span>
        )}
        {entry.proposalId && (
          <Link
            href={`/proposals?id=${encodeURIComponent(entry.proposalId)}`}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-[var(--shadow-sm)] transition-colors hover:bg-muted/60"
          >
            Open proposal
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        )}
        <button
          type="button"
          onClick={onRerun}
          disabled={rerunDisabled}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-transparent px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/40 disabled:opacity-50"
        >
          <Brain className="h-4 w-4 text-muted-foreground" />
          Re-run
        </button>
        <Link
          href={discoverHref}
          className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-accent"
        >
          Open Discover
        </Link>
        {entry.status !== "APPROVED" && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-loss/10 hover:text-loss"
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </button>
        )}
      </div>
      {showDraft && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Creates a proposal for your approval. Does not send an order.
        </p>
      )}
    </div>
  );
}
