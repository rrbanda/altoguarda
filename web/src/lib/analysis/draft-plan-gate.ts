/**
 * OD-AN-01 / OD-AN-05 — conviction gates for user-triggered Draft Plan.
 * Shared by API service and Analysis UI (keep rules in sync).
 */

import { normalizeConviction } from "@/lib/services/analysis-result-parse";
import type { TradingMode } from "@/types/trading";

export const DRAFT_PLAN_BUYISH = new Set(["STRONG_BUY", "BUY"]);

export function convictionAllowsDraftPlan(
  raw: string | null | undefined
): boolean {
  const normalized = normalizeConviction(raw);
  return normalized != null && DRAFT_PLAN_BUYISH.has(normalized);
}

export type DraftPlanBlockCode = "CONVICTION_BLOCKED" | "LIVE_CONVICTION_BLOCKED";

export function getDraftPlanConvictionBlock(opts: {
  convictionRaw: string | null | undefined;
  tradingMode: TradingMode;
}): { blocked: false } | { blocked: true; code: DraftPlanBlockCode; message: string } {
  if (convictionAllowsDraftPlan(opts.convictionRaw)) {
    return { blocked: false };
  }

  const normalized = normalizeConviction(opts.convictionRaw);
  const label = normalized ?? "none";

  if (opts.tradingMode === "LIVE") {
    return {
      blocked: true,
      code: "LIVE_CONVICTION_BLOCKED",
      message:
        `Draft Plan is blocked in LIVE mode: only BUY or STRONG_BUY may draft a plan (conviction: ${label}). ` +
        "HOLD, UNDERWEIGHT, SELL, and REVIEW cannot create proposals.",
    };
  }

  return {
    blocked: true,
    code: "CONVICTION_BLOCKED",
    message: `Draft Plan requires BUY or STRONG_BUY (got ${label})`,
  };
}
