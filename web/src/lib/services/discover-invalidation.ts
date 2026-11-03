/**
 * Discover Phase D1/D4 — deterministic invalidation rules.
 * Thresholds documented in feature-discovery.md Phase D.
 */

import {
  MIN_AVG_VOLUME_50,
  MIN_SWING_PRICE,
} from "@/lib/services/scoring-engine";

export const SEPA_INVALID_MAX = 4; // passCount < 5
export const RS_CLIFF = 30;

export interface InvalidationInput {
  symbol: string;
  sepaPassCount: number;
  price: number;
  sma50: number;
  relativeStrength: number;
  /** True if this symbol already exists as an active pipeline candidate */
  isExistingCandidate: boolean;
  /** When false, SEPA/quality pre-filter failed — always drop existing names */
  preFilterPassed?: boolean;
  /** 50-day average volume when known (quality floor) */
  avgVolume50?: number | null;
  /** Insufficient bars to re-score an existing pipeline name */
  insufficientHistory?: boolean;
}

export interface InvalidationDecision {
  symbol: string;
  invalidate: boolean;
  reasons: string[];
}

export function evaluateInvalidation(input: InvalidationInput): InvalidationDecision {
  const reasons: string[] = [];
  if (!input.isExistingCandidate) {
    return { symbol: input.symbol, invalidate: false, reasons };
  }

  if (input.insufficientHistory) {
    reasons.push("insufficient price history on re-scan");
  }
  if (input.preFilterPassed === false) {
    reasons.push("failed SEPA/quality pre-filter");
  }
  if (input.sepaPassCount < 5) {
    reasons.push(`SEPA ${input.sepaPassCount}/8 (<5)`);
  }
  if (input.sma50 > 0 && input.price < input.sma50) {
    reasons.push(`price $${input.price.toFixed(2)} below SMA50 $${input.sma50.toFixed(2)}`);
  }
  if (input.relativeStrength < RS_CLIFF) {
    reasons.push(`RS cliff ${input.relativeStrength} (<${RS_CLIFF})`);
  }
  if (!(input.price >= MIN_SWING_PRICE)) {
    reasons.push(`price $${input.price.toFixed(2)} below $${MIN_SWING_PRICE} floor`);
  }
  if (
    input.avgVolume50 != null &&
    !(input.avgVolume50 >= MIN_AVG_VOLUME_50)
  ) {
    reasons.push(
      `avg volume ${Math.round(input.avgVolume50).toLocaleString()} < ${MIN_AVG_VOLUME_50.toLocaleString()}`
    );
  }

  return {
    symbol: input.symbol,
    invalidate: reasons.length > 0,
    reasons,
  };
}

export function reasonSummary(decisions: InvalidationDecision[]): string {
  const parts = decisions
    .filter((d) => d.invalidate)
    .map((d) => `${d.symbol}: ${d.reasons.join("; ")}`);
  return parts.slice(0, 5).join(" | ") || "structure broke";
}
