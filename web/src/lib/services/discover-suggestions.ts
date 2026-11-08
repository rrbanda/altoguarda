/**
 * Discover Phase D2 — manual promote suggestions.
 * ≤10% of pivot is handled by scan-time auto-promote (discover-auto-promote).
 * Banner shows remaining Qualified names in the 10–15% forming band.
 */

import { getCandidatesByStage } from "@/lib/services/candidate-service";
import { AUTO_PROMOTE_PIVOT_PCT } from "@/lib/services/discover-auto-promote";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { setupMatchesStrategy } from "@/lib/strategy-templates";

export interface PromoteSuggestion {
  id: number;
  symbol: string;
  stage: string;
  distanceToPivotPct: number;
  score: number;
  sepaPassCount: number | null;
  message: string;
}

const SUGGEST_MAX_PCT = 15;

/** Qualified names in (10%, 15%] of pivot — setup forming, trader may promote. */
export async function getPromoteSuggestions(): Promise<PromoteSuggestion[]> {
  const [watchlist, plan] = await Promise.all([
    getCandidatesByStage("WATCHLIST"),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;
  const out: PromoteSuggestion[] = [];

  for (const c of watchlist) {
    if (c.distanceToPivotPct == null) continue;
    const dist = parseFloat(c.distanceToPivotPct);
    if (!Number.isFinite(dist)) continue;
    const abs = Math.abs(dist);
    if (abs > SUGGEST_MAX_PCT) continue;
    if (abs <= AUTO_PROMOTE_PIVOT_PCT) continue;
    if (
      strategyId &&
      c.setupType &&
      c.setupType !== "SEPA" &&
      c.setupType !== "NONE" &&
      !setupMatchesStrategy(c.setupType, strategyId)
    ) {
      continue;
    }
    out.push({
      id: c.id,
      symbol: c.symbol,
      stage: c.stage,
      distanceToPivotPct: dist,
      score: c.score,
      sepaPassCount: c.sepaPassCount,
      message: `${c.symbol} is within 15% of pivot (${dist.toFixed(1)}%) — setup forming`,
    });
  }

  out.sort(
    (a, b) => Math.abs(a.distanceToPivotPct) - Math.abs(b.distanceToPivotPct)
  );
  return out;
}
