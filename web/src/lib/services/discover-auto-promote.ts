/**
 * Discover — deterministic auto-promote + auto-propose.
 * Stage transitions: WATCHLIST → ON_DECK (near pivot), ON_DECK → ACTIONABLE
 * (classifyActionQueue), ACTIONABLE → Proposal (top 3 with trade plan).
 * Never submits broker orders. ADR-0001 respected.
 *
 * Refs: feature-discovery.md §1 (auto-promote within 10% of pivot)
 */

import {
  getCandidatesByStage,
  getCandidate,
  promoteCandidate,
  demoteCandidate,
  rejectCandidate,
  markExecuted,
  type CandidateStage,
} from "@/lib/services/candidate-service";
import { ensureTradePlanOnPromote, parseMoney } from "@/lib/services/candidate-trade-plan";
import { bridgeDiscoverToWatchlist, expireWatchlistForCandidate } from "@/lib/services/watchlist-service";
import { rehydrateAndClassify } from "./candidate-rehydrate";
import { draftProposalFromAnalysisRun } from "./analysis-run-service";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { setupMatchesStrategy, isMechanical } from "@/lib/strategy-templates";
import { db } from "@/lib/db";
import { proposals, analysisRuns } from "@/db/schema";
import { eq, and, or, desc } from "drizzle-orm";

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
  const [watchlist, plan] = await Promise.all([
    getCandidatesByStage("WATCHLIST"),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;
  const results: AutoPromoteResult[] = [];

  for (const c of watchlist) {
    const dist =
      c.distanceToPivotPct != null ? parseFloat(c.distanceToPivotPct) : null;
    if (!shouldAutoPromoteToOnDeck(c.stage, dist)) continue;

    if (strategyId && c.setupType && !setupMatchesStrategy(c.setupType, strategyId)) {
      continue;
    }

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

    try {
      await bridgeDiscoverToWatchlist(c);
    } catch (err) {
      console.warn(
        `[auto-promote] watchlist bridge failed for ${c.symbol}:`,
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

/* ── Auto-promote ON_DECK → ACTIONABLE (deterministic) ─── */

export interface EvalCycleResult {
  promoted: { id: number; symbol: string; actionQueue: string }[];
  demoted: { id: number; symbol: string; reason: string }[];
  rejected: { id: number; symbol: string; reason: string }[];
}

export async function autoPromoteToActionable(): Promise<EvalCycleResult> {
  const classified = await rehydrateAndClassify();
  const result: EvalCycleResult = { promoted: [], demoted: [], rejected: [] };

  for (const { candidate: c, actionQueue } of classified) {
    try {
      if (c.stage === "ON_DECK" && actionQueue === "ACTIONABLE") {
        try {
          await ensureTradePlanOnPromote(c.id);
        } catch (err) {
          console.warn(
            `[discover-eval] plan draft failed for ${c.symbol}:`,
            err instanceof Error ? err.message : err
          );
        }

        const refreshed = await getCandidate(c.id);
        const hasCompletePlan =
          refreshed &&
          parseMoney(refreshed.planEntry) != null &&
          parseMoney(refreshed.planStop) != null &&
          parseMoney(refreshed.planTarget) != null;

        if (!hasCompletePlan) {
          console.info(
            `[discover-eval] ${c.symbol}: ACTIONABLE-ready but trade plan incomplete, skipping`
          );
          continue;
        }

        await promoteCandidate(c.id, {
          note: `auto: classifyActionQueue=ACTIONABLE (score ${c.score})`,
        });
        try { await bridgeDiscoverToWatchlist(c); } catch {}
        result.promoted.push({ id: c.id, symbol: c.symbol, actionQueue });
        console.log(`[discover-eval] promoted ${c.symbol} ON_DECK → ACTIONABLE`);
      }

      if (c.stage === "ON_DECK" && actionQueue === "DAMAGED") {
        await rejectCandidate(c.id, `auto: structure damaged (classifyActionQueue=DAMAGED)`);
        try { await expireWatchlistForCandidate(c.id); } catch {}
        result.rejected.push({ id: c.id, symbol: c.symbol, reason: "DAMAGED" });
        console.log(`[discover-eval] rejected ${c.symbol} (DAMAGED)`);
      }

      if (c.stage === "ACTIONABLE" && (actionQueue === "DAMAGED" || actionQueue === "EXTENDED")) {
        await demoteCandidate(c.id);
        result.demoted.push({ id: c.id, symbol: c.symbol, reason: actionQueue });
        console.log(`[discover-eval] demoted ${c.symbol} ACTIONABLE → ON_DECK (${actionQueue})`);
      }
    } catch (err) {
      console.error(`[discover-eval] ${c.symbol} transition failed:`, err);
    }
  }

  return result;
}

/* ── Auto-create proposals for top ACTIONABLE candidates ── */

const MAX_AUTO_PROPOSALS = 3;

export interface AutoProposalResult {
  id: number;
  symbol: string;
  proposalId: string;
  riskGateDecision: string;
}

export async function autoCreateProposals(): Promise<AutoProposalResult[]> {
  const [actionable, plan] = await Promise.all([
    getCandidatesByStage("ACTIONABLE"),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;
  const automationLevel = plan?.automationLevel ?? "assisted";
  const strategyFiltered = strategyId
    ? actionable.filter(
        (c) => !c.setupType || setupMatchesStrategy(c.setupType, strategyId),
      )
    : actionable;
  const sorted = [...strategyFiltered].sort((a, b) => b.score - a.score);
  const top = sorted.slice(0, MAX_AUTO_PROPOSALS);
  const results: AutoProposalResult[] = [];
  const DRAFTABLE_CONVICTIONS = new Set(["BUY", "STRONG_BUY"]);
  const recentCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  for (const c of top) {
    try {
      const existing = await db
        .select({ proposalId: proposals.proposalId })
        .from(proposals)
        .where(
          and(
            eq(proposals.discoverCandidateId, c.id),
            or(
              eq(proposals.status, "PENDING"),
              eq(proposals.status, "APPROVED"),
              eq(proposals.status, "EXECUTED")
            )
          )
        );
      if (existing.length > 0) continue;

      // Mechanical: agent screening = analysis — bypass analysis requirement
      if (isMechanical(automationLevel)) {
        const candidate = await getCandidate(c.id);
        if (!candidate) continue;
        const entry = parseMoney(candidate.planEntry);
        const stop = parseMoney(candidate.planStop);
        const target = parseMoney(candidate.planTarget);
        if (!entry || !stop || !target) {
          console.info(`[discover-eval] ${c.symbol}: mechanical but no trade plan, skipping`);
          continue;
        }
        let quantity = candidate.planShares ?? 0;
        if (quantity === 0) {
          try {
            const { getBroker } = await import("@/lib/broker");
            const { computePositionSize } = await import("@/lib/services/risk-engine");
            const balances = await getBroker().getBalances();
            quantity = computePositionSize({ equity: balances.equity, entryPrice: entry, stopPrice: stop }).quantity;
          } catch { quantity = 1; }
        }
        const { createProposal } = await import("@/lib/services/proposal-service");
        const draftResult = await createProposal({
          symbol: c.symbol,
          companyName: candidate.companyName ?? undefined,
          side: "BUY",
          setupType: candidate.setupType ?? "SEPA",
          entryPrice: entry,
          stopPrice: stop,
          targetPrice: target,
          quantity,
          rationale: candidate.explanation ?? "Mechanical strategy: agent-screened candidate",
          discoverCandidateId: c.id,
          analysisMetadata: { source: "discover_auto_propose", discoverCandidateId: c.id },
        });
        await markExecuted(c.id);
        try { await expireWatchlistForCandidate(c.id); } catch {}
        results.push({
          id: c.id,
          symbol: c.symbol,
          proposalId: draftResult.proposalId,
          riskGateDecision: draftResult.riskGateDecision ?? "ALLOW",
        });
        console.log(`[discover-eval] mechanical auto-proposal created for ${c.symbol}`);
        continue;
      }

      // Require a completed analysis with BUY/STRONG_BUY conviction
      const [recentAnalysis] = await db
        .select()
        .from(analysisRuns)
        .where(
          and(
            eq(analysisRuns.symbol, c.symbol),
            eq(analysisRuns.status, "COMPLETED")
          )
        )
        .orderBy(desc(analysisRuns.startedAt))
        .limit(1);

      if (
        !recentAnalysis ||
        new Date(recentAnalysis.startedAt) < recentCutoff
      ) {
        console.info(
          `[discover-eval] ${c.symbol}: skipping proposal — no recent completed analysis`
        );
        continue;
      }

      if (!DRAFTABLE_CONVICTIONS.has(recentAnalysis.convictionRating ?? "")) {
        console.info(
          `[discover-eval] ${c.symbol}: skipping proposal — conviction is ${recentAnalysis.convictionRating}, need BUY or STRONG_BUY`
        );
        continue;
      }

      const draftResult = await draftProposalFromAnalysisRun(
        recentAnalysis.runId,
        { source: "discover_auto_propose", discoverCandidateId: c.id },
      );

      await markExecuted(c.id);
      try { await expireWatchlistForCandidate(c.id); } catch {}

      results.push({
        id: c.id,
        symbol: c.symbol,
        proposalId: draftResult.proposalId,
        riskGateDecision:
          "riskGateDecision" in draftResult
            ? draftResult.riskGateDecision
            : "ALLOW",
      });
      console.log(
        `[discover-eval] auto-proposal created for ${c.symbol} from analysis ${recentAnalysis.runId}`
      );
    } catch (err) {
      console.error(`[discover-eval] proposal for ${c.symbol} failed:`, err);
    }
  }

  return results;
}
