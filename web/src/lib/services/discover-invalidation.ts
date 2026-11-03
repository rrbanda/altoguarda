/**
 * Discover Phase D1/D4 — deterministic invalidation rules.
 * Thresholds documented in feature-discovery.md Phase D.
 */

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

  if (input.sepaPassCount < 5) {
    reasons.push(`SEPA ${input.sepaPassCount}/8 (<5)`);
  }
  if (input.sma50 > 0 && input.price < input.sma50) {
    reasons.push(`price $${input.price.toFixed(2)} below SMA50 $${input.sma50.toFixed(2)}`);
  }
  if (input.relativeStrength < RS_CLIFF) {
    reasons.push(`RS cliff ${input.relativeStrength} (<${RS_CLIFF})`);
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
