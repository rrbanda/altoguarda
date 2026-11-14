/**
 * Candidate Service — Discover pipeline CRUD
 *
 * Manages the three-stage pipeline: WATCHLIST → ON_DECK → ACTIONABLE.
 * Each candidate is a persistent record that tracks a stock through its
 * lifecycle, from initial scan to trade execution or rejection.
 *
 * Refs: feature-discovery.md §1 (Opportunity Lifecycle)
 */

import { db } from "@/lib/db";
import { discoverCandidates } from "@/db/schema";
import { desc, eq, and, or, type SQL } from "drizzle-orm";

/** Active stages filter — replaces inArray for compatibility */
function activeStageFilter() {
  return or(
    eq(discoverCandidates.stage, "WATCHLIST"),
    eq(discoverCandidates.stage, "ON_DECK"),
    eq(discoverCandidates.stage, "ACTIONABLE")
  )!;
}

/* ── Types ──────────────────────────────────────────────── */

export type CandidateStage =
  | "WATCHLIST"
  | "ON_DECK"
  | "ACTIONABLE"
  | "EXECUTED"
  | "REJECTED";

export interface CandidateInput {
  symbol: string;
  companyName?: string;
  score: number;
  baseScore?: number;
  sepaPassCount?: number;
  sepaDetails?: string;
  setupType?: string;
  currentPrice?: number;
  pivotPrice?: number;
  distanceToPivotPct?: number;
  volumeSignal?: string;
  relativeStrength?: number;
  explanation?: string;
  setupReasoning?: string;
  tvConsensus?: string;
  sector?: string;
  earningsDays?: number;
  riskNote?: string;
  sources?: string[];
  lastScanId?: string;
  /** Last ~20 daily closes for sparklines */
  priceHistory?: Array<{ date: string; close: number }>;
  /** Override initial pipeline stage (defaults to WATCHLIST) */
  stage?: "WATCHLIST" | "ON_DECK" | "ACTIONABLE";
}

export interface TradePlan {
  entry: string;
  stop: string;
  target: string;
  rewardRisk?: number;
  shares?: number;
  riskAmount?: number;
  riskPct?: number;
}

/* ── Reads ──────────────────────────────────────────────── */

/** Get all candidates in a specific stage, sorted appropriately */
export async function getCandidatesByStage(stage: CandidateStage) {
  const sortCol =
    stage === "ACTIONABLE" ? discoverCandidates.distanceToPivotPct :
    stage === "ON_DECK" ? discoverCandidates.distanceToPivotPct :
    discoverCandidates.score;

  const order = stage === "WATCHLIST" ? desc(sortCol) : sortCol;

  return db
    .select()
    .from(discoverCandidates)
    .where(eq(discoverCandidates.stage, stage))
    .orderBy(desc(discoverCandidates.score));
}

/** Get all active candidates (not rejected/executed) */
export async function getActiveCandidates() {
  return db
    .select()
    .from(discoverCandidates)
    .where(
      activeStageFilter()
    )
    .orderBy(desc(discoverCandidates.score));
}

/** Get pipeline counts per stage */
export async function getPipelineCounts() {
  // Simple approach: count from the full candidate list to avoid groupBy issues
  const all = await db
    .select({ stage: discoverCandidates.stage })
    .from(discoverCandidates)
    .where(
      activeStageFilter()
    );

  const counts: Record<string, number> = { WATCHLIST: 0, ON_DECK: 0, ACTIONABLE: 0 };
  for (const row of all) {
    if (row.stage in counts) counts[row.stage]++;
  }
  return counts;
}

/** Get a single candidate by ID */
export async function getCandidate(id: number) {
  const [row] = await db
    .select()
    .from(discoverCandidates)
    .where(eq(discoverCandidates.id, id));
  return row ?? null;
}

/** Get a candidate by symbol (active only) */
export async function getCandidateBySymbol(symbol: string) {
  const [row] = await db
    .select()
    .from(discoverCandidates)
    .where(
      and(
        eq(discoverCandidates.symbol, symbol.toUpperCase()),
        activeStageFilter()
      )
    );
  return row ?? null;
}

/* ── Writes ─────────────────────────────────────────────── */

/** Add a new candidate to the watchlist (from scan or manual) */
export async function addCandidate(input: CandidateInput) {
  // Check if already exists as active
  const existing = await getCandidateBySymbol(input.symbol);
  if (existing) {
    // Update the existing record with fresh scan data
    return updateCandidateFromScan(existing.id, input);
  }

  const [inserted] = await db
    .insert(discoverCandidates)
    .values({
      symbol: input.symbol.toUpperCase(),
      companyName: input.companyName,
      stage: input.stage ?? "WATCHLIST",
      score: input.score,
      baseScore: input.baseScore,
      sepaPassCount: input.sepaPassCount,
      sepaDetails: input.sepaDetails,
      setupType: input.setupType,
      currentPrice: input.currentPrice?.toString(),
      pivotPrice: input.pivotPrice?.toString(),
      distanceToPivotPct: input.distanceToPivotPct?.toString(),
      volumeSignal: input.volumeSignal,
      relativeStrength: input.relativeStrength,
      explanation: input.explanation,
      setupReasoning: input.setupReasoning,
      tvConsensus: input.tvConsensus,
      sector: input.sector,
      earningsDays: input.earningsDays,
      riskNote: input.riskNote,
      sources: input.sources,
      lastScanId: input.lastScanId,
      scoreHistory: JSON.stringify([{ date: new Date().toISOString(), score: input.score }]),
      priceHistory: input.priceHistory
        ? JSON.stringify(input.priceHistory.slice(-20))
        : null,
      stageHistory: JSON.stringify([{ date: new Date().toISOString(), from: null, to: input.stage ?? "WATCHLIST" }]),
    })
    .returning();
  return inserted;
}

/** Update a candidate with fresh scan data (nightly re-scan) */
async function updateCandidateFromScan(id: number, input: CandidateInput) {
  // Fetch current for history append
  const current = await getCandidate(id);
  const prevHistory: Array<{ date: string; score: number }> = current?.scoreHistory
    ? JSON.parse(current.scoreHistory)
    : [];
  prevHistory.push({ date: new Date().toISOString(), score: input.score });
  // Keep last 30 entries
  const scoreHistory = JSON.stringify(prevHistory.slice(-30));

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      score: input.score,
      baseScore: input.baseScore,
      sepaPassCount: input.sepaPassCount,
      sepaDetails: input.sepaDetails,
      setupType: input.setupType ?? current?.setupType,
      currentPrice: input.currentPrice?.toString(),
      // Always replace structure levels from scan/rehydrate — undefined clears stale pivots
      pivotPrice:
        input.pivotPrice != null ? input.pivotPrice.toString() : null,
      distanceToPivotPct:
        input.distanceToPivotPct != null
          ? input.distanceToPivotPct.toString()
          : null,
      volumeSignal: input.volumeSignal,
      relativeStrength: input.relativeStrength,
      explanation: input.explanation ?? current?.explanation,
      tvConsensus: input.tvConsensus ?? current?.tvConsensus,
      sector: input.sector ?? current?.sector,
      earningsDays: input.earningsDays,
      riskNote: input.riskNote,
      sources: input.sources,
      lastScanId: input.lastScanId,
      scoreHistory,
      ...(input.priceHistory
        ? { priceHistory: JSON.stringify(input.priceHistory.slice(-20)) }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Promote a candidate to the next stage */
export async function promoteCandidate(
  id: number,
  opts?: { note?: string }
) {
  const current = await getCandidate(id);
  if (!current) throw new Error("Candidate not found");

  const transitions: Record<string, CandidateStage> = {
    WATCHLIST: "ON_DECK",
    ON_DECK: "ACTIONABLE",
  };

  const nextStage = transitions[current.stage];
  if (!nextStage) {
    // Idempotent: already Actionable / Executed / Rejected — no-op for stale UI clicks
    if (
      current.stage === "ACTIONABLE" ||
      current.stage === "EXECUTED" ||
      current.stage === "REJECTED"
    ) {
      return current;
    }
    const err = new Error(`Cannot promote from ${current.stage}`);
    (err as Error & { code?: string }).code = "INVALID_TRANSITION";
    throw err;
  }

  // Append to stage history
  const history: Array<{
    date: string;
    from: string | null;
    to: string;
    note?: string;
  }> = current.stageHistory ? JSON.parse(current.stageHistory) : [];
  history.push({
    date: new Date().toISOString(),
    from: current.stage,
    to: nextStage,
    ...(opts?.note ? { note: opts.note } : {}),
  });

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      stage: nextStage,
      promotedAt: new Date(),
      stageHistory: JSON.stringify(history),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Demote a candidate to the previous stage */
export async function demoteCandidate(id: number) {
  const current = await getCandidate(id);
  if (!current) throw new Error("Candidate not found");

  const transitions: Record<string, CandidateStage> = {
    ACTIONABLE: "ON_DECK",
    ON_DECK: "WATCHLIST",
  };

  const prevStage = transitions[current.stage];
  if (!prevStage) throw new Error(`Cannot demote from ${current.stage}`);

  const history: Array<{ date: string; from: string | null; to: string }> = current.stageHistory
    ? JSON.parse(current.stageHistory)
    : [];
  history.push({ date: new Date().toISOString(), from: current.stage, to: prevStage });

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      stage: prevStage,
      stageHistory: JSON.stringify(history),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Reject a candidate with a reason */
export async function rejectCandidate(id: number, reason: string) {
  const current = await getCandidate(id);
  if (!current) throw new Error("Candidate not found");

  const history: Array<{ date: string; from: string | null; to: string }> = current.stageHistory
    ? JSON.parse(current.stageHistory)
    : [];
  history.push({ date: new Date().toISOString(), from: current.stage, to: "REJECTED" });

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      stage: "REJECTED",
      rejectionReason: reason,
      rejectedAt: new Date(),
      stageHistory: JSON.stringify(history),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Update trade plan on a candidate */
export async function updateTradePlan(id: number, plan: TradePlan) {
  const [updated] = await db
    .update(discoverCandidates)
    .set({
      planEntry: plan.entry,
      planStop: plan.stop,
      planTarget: plan.target,
      planRewardRisk: plan.rewardRisk?.toString(),
      planShares: plan.shares,
      planRiskAmount: plan.riskAmount?.toString(),
      planRiskPct: plan.riskPct?.toString(),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Set or clear a price alert */
export async function setAlert(id: number, price: number | null) {
  const [updated] = await db
    .update(discoverCandidates)
    .set({
      alertPrice: price?.toString() ?? null,
      alertActive: price !== null,
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Mark candidate as executed (handed off to trade workflow) */
export async function markExecuted(id: number) {
  const current = await getCandidate(id);
  if (!current) throw new Error("Candidate not found");

  const history: Array<{ date: string; from: string | null; to: string }> = current.stageHistory
    ? JSON.parse(current.stageHistory)
    : [];
  history.push({ date: new Date().toISOString(), from: current.stage, to: "EXECUTED" });

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      stage: "EXECUTED",
      stageHistory: JSON.stringify(history),
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, id))
    .returning();
  return updated;
}

/** Invalidate candidates whose SEPA broke (called by nightly re-scan) */
export async function invalidateBrokenCandidates(
  brokenSymbols: string[],
  reason: string
) {
  if (brokenSymbols.length === 0) return [];

  // Process one at a time to avoid inArray compatibility issues
  const results = [];
  for (const sym of brokenSymbols) {
    const current = await getCandidateBySymbol(sym);
    const history: Array<{ date: string; from: string | null; to: string; note?: string }> =
      current?.stageHistory ? JSON.parse(current.stageHistory) : [];
    history.push({
      date: new Date().toISOString(),
      from: current?.stage ?? null,
      to: "REJECTED",
      note: reason,
    });

    const [row] = await db
      .update(discoverCandidates)
      .set({
        stage: "REJECTED",
        rejectionReason: `Auto-invalidated: ${reason}`,
        rejectedAt: new Date(),
        stageHistory: JSON.stringify(history),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(discoverCandidates.symbol, sym),
          activeStageFilter()
        )
      )
      .returning();
    if (row) results.push(row);
  }
  return results;
}

/** Phase E4 — append a lesson from trade reflection onto candidate stage history */
export async function appendCandidateLesson(
  candidateId: number,
  lesson: string
) {
  const current = await getCandidate(candidateId);
  if (!current) return null;

  const history: Array<{
    date: string;
    from: string | null;
    to: string;
    note?: string;
  }> = current.stageHistory ? JSON.parse(current.stageHistory) : [];
  history.push({
    date: new Date().toISOString(),
    from: current.stage,
    to: current.stage,
    note: `Lesson: ${lesson.slice(0, 500)}`,
  });

  const [updated] = await db
    .update(discoverCandidates)
    .set({
      stageHistory: JSON.stringify(history.slice(-50)),
      riskNote: current.riskNote
        ? `${current.riskNote}\n[Lesson] ${lesson.slice(0, 200)}`
        : `[Lesson] ${lesson.slice(0, 200)}`,
      updatedAt: new Date(),
    })
    .where(eq(discoverCandidates.id, candidateId))
    .returning();
  return updated;
}
