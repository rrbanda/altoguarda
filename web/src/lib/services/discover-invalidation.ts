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

export interface InvalidationOverrides {
  rsCliff?: number;
  minSwingPrice?: number;
  minAvgVolume50?: number;
  sepaPassThreshold?: number;
}

export interface InvalidationInput {
  symbol: string;
  sepaPassCount: number;
  price: number;
  sma50: number;
  relativeStrength: number;
  isExistingCandidate: boolean;
  preFilterPassed?: boolean;
  avgVolume50?: number | null;
  insufficientHistory?: boolean;
  overrides?: InvalidationOverrides;
  strategyId?: string;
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

  const defaultRsCliff = input.strategyId === "CONSERVATIVE_RS" ? 70 : RS_CLIFF;
  const rsCliff = input.overrides?.rsCliff ?? defaultRsCliff;
  const minPrice = input.overrides?.minSwingPrice ?? MIN_SWING_PRICE;
  const minVol = input.overrides?.minAvgVolume50 ?? MIN_AVG_VOLUME_50;
  const sepaThreshold = input.overrides?.sepaPassThreshold ?? 5;

  if (input.insufficientHistory) {
    reasons.push("insufficient price history on re-scan");
  }
  if (input.preFilterPassed === false) {
    reasons.push("failed SEPA/quality pre-filter");
  }
  if (input.sepaPassCount < sepaThreshold) {
    reasons.push(`SEPA ${input.sepaPassCount}/8 (<${sepaThreshold})`);
  }
  if (input.sma50 > 0 && input.price < input.sma50) {
    if (input.strategyId !== "TREND_PULLBACK") {
      reasons.push(`price $${input.price.toFixed(2)} below SMA50 $${input.sma50.toFixed(2)}`);
    }
  }
  if (input.relativeStrength < rsCliff) {
    reasons.push(`RS cliff ${input.relativeStrength} (<${rsCliff})`);
  }
  if (!(input.price >= minPrice)) {
    reasons.push(`price $${input.price.toFixed(2)} below $${minPrice} floor`);
  }
  if (
    input.avgVolume50 != null &&
    !(input.avgVolume50 >= minVol)
  ) {
    reasons.push(
      `avg volume ${Math.round(input.avgVolume50).toLocaleString()} < ${minVol.toLocaleString()}`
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
