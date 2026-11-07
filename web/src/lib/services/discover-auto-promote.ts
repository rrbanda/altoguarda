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
import { createProposal } from "@/lib/services/proposal-service";
import { getBroker } from "@/lib/broker";
import { computePositionSize } from "@/lib/services/risk-engine";
import { bridgeDiscoverToWatchlist, expireWatchlistForCandidate } from "@/lib/services/watchlist-service";
import { rehydrateAndClassify } from "./candidate-rehydrate";
import { db } from "@/lib/db";
import { proposals } from "@/db/schema";
import { eq, and, or } from "drizzle-orm";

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
  const actionable = await getCandidatesByStage("ACTIONABLE");
  const sorted = [...actionable].sort((a, b) => b.score - a.score);
  const top = sorted.slice(0, MAX_AUTO_PROPOSALS);
  const results: AutoProposalResult[] = [];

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

      const entry =
        parseMoney(c.planEntry) ??
        (c.currentPrice ? parseFloat(c.currentPrice) : null);
      const stop = parseMoney(c.planStop);
      const target = parseMoney(c.planTarget);
      if (!entry || !stop || !target) {
        console.info(
          `[discover-eval] ${c.symbol}: skipping proposal — incomplete trade plan`
        );
        continue;
      }

      let quantity = c.planShares && c.planShares > 0 ? c.planShares : 0;
      if (quantity === 0) {
        try {
          const balances = await getBroker().getBalances();
          quantity = computePositionSize({
            equity: balances.equity,
            entryPrice: entry,
            stopPrice: stop,
          }).quantity;
        } catch {
          quantity = 1;
        }
      }

      const proposal = await createProposal({
        symbol: c.symbol,
        companyName: c.companyName ?? undefined,
        side: "BUY",
        setupType: c.setupType ?? "SEPA",
        entryPrice: entry,
        stopPrice: stop,
        targetPrice: target,
        quantity,
        rationale: c.explanation ?? undefined,
        discoverCandidateId: c.id,
        analysisMetadata: {
          source: "discover_auto_propose",
          candidateId: c.id,
          sepaPassCount: c.sepaPassCount,
          baseScore: c.baseScore,
        },
      });

      await markExecuted(c.id);
      try { await expireWatchlistForCandidate(c.id); } catch {}

      results.push({
        id: c.id,
        symbol: c.symbol,
        proposalId: proposal.proposalId,
        riskGateDecision: proposal.riskGateDecision,
      });
      console.log(
        `[discover-eval] auto-proposal created for ${c.symbol} (${proposal.riskGateDecision})`
      );
    } catch (err) {
      console.error(`[discover-eval] proposal for ${c.symbol} failed:`, err);
    }
  }

  return results;
}
