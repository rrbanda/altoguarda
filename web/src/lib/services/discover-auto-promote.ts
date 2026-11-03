/**
 * Discover — true auto-promote Qualified → On Deck when within 10% of pivot.
 * Deterministic; does not submit orders. Drafts a plan via ensureTradePlanOnPromote.
 *
 * Refs: feature-discovery.md §1 (auto-promote within 10% of pivot)
 */

import {
  getCandidatesByStage,
  promoteCandidate,
  type CandidateStage,
} from "@/lib/services/candidate-service";
import { ensureTradePlanOnPromote } from "@/lib/services/candidate-trade-plan";

export const AUTO_PROMOTE_PIVOT_PCT = 10;

export interface AutoPromoteResult {
  id: number;
  symbol: string;
  distanceToPivotPct: number;
  from: CandidateStage;
  to: CandidateStage;
}

export function shouldAutoPromoteToOnDeck(
  stage: string,
  distanceToPivotPct: number | null | undefined
): boolean {
  if (stage !== "WATCHLIST") return false;
  if (distanceToPivotPct == null || !Number.isFinite(distanceToPivotPct)) {
    return false;
  }
  return Math.abs(distanceToPivotPct) <= AUTO_PROMOTE_PIVOT_PCT;
}

/**
 * Promote all Qualified candidates within 10% of pivot to On Deck,
 * then ensure a draft trade plan exists.
 */
export async function autoPromoteNearPivot(): Promise<AutoPromoteResult[]> {
  const watchlist = await getCandidatesByStage("WATCHLIST");
  const results: AutoPromoteResult[] = [];

  for (const c of watchlist) {
    const dist =
      c.distanceToPivotPct != null ? parseFloat(c.distanceToPivotPct) : null;
    if (!shouldAutoPromoteToOnDeck(c.stage, dist)) continue;

    const updated = await promoteCandidate(c.id, {
      note: `auto: within ${AUTO_PROMOTE_PIVOT_PCT}% of pivot (${dist!.toFixed(1)}%)`,
    });

    try {
      await ensureTradePlanOnPromote(c.id);
    } catch (err) {
      console.warn(
        `[auto-promote] plan draft failed for ${c.symbol}:`,
        err instanceof Error ? err.message : err
      );
    }

    results.push({
      id: updated.id,
      symbol: updated.symbol,
      distanceToPivotPct: dist!,
      from: "WATCHLIST",
      to: "ON_DECK",
    });
  }

  return results;
}
