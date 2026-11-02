/**
 * Discovery service — scan runs + candidates CRUD
 *
 * Handles persistence for the orchestrated scan pipeline:
 *   scan_runs — tracks each scan execution with regime, timing, counts
 *   scan_results — individual scored candidates with action queues
 *
 * Refs: feature-discovery.md §3, scoring-engine.ts, universe-builder.ts
 */

import { db } from "@/lib/db";
import { scanResults, scanRuns } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import type { ActionQueue } from "./scoring-engine";

/* ── Types ──────────────────────────────────────────────── */

export interface ScanCandidateInput {
  symbol: string;
  companyName?: string;
  score: number;
  rank: number;
  setupType: string;
  currentPrice?: number;
  entryZone?: string;
  stopArea?: string;
  targetArea?: string;
  rewardToRisk?: number;
  volumeSignal?: string;
  relativeStrength?: number;
  sector?: string;
  earningsDays?: number;
  scansMatched?: string[];
  riskNote?: string;
  trendStatus?: string;
  actionQueue?: ActionQueue;
  baseScore?: number;
  sepaPassCount?: number;
  pivotPrice?: number;
  distanceToPivot?: number;
  setupReasoning?: string;
  dataTimestamp?: string;
}

export interface ScanRunInput {
  status: "RUNNING" | "COMPLETED" | "FAILED" | "NO_TRADE";
  regime?: string;
  regimeData?: string;
  candidateCount?: number;
  qualifiedCount?: number;
  universeSize?: number;
  noTradeReason?: string;
  triggeredBy?: string;
  scanDurationMs?: number;
  candidates?: ScanCandidateInput[];
}

/* ── Reads ──────────────────────────────────────────────── */

export async function getLatestScan() {
  const [run] = await db
    .select()
    .from(scanRuns)
    .orderBy(desc(scanRuns.startedAt))
    .limit(1);
  return run ?? null;
}

export async function listScanRuns(limit = 10) {
  return db
    .select()
    .from(scanRuns)
    .orderBy(desc(scanRuns.startedAt))
    .limit(limit);
}

export async function getScanCandidates(scanId: string) {
  return db
    .select()
    .from(scanResults)
    .where(eq(scanResults.scanId, scanId))
    .orderBy(scanResults.rank);
}

export async function getLatestScanWithCandidates() {
  const run = await getLatestScan();
  if (!run) return { scan: null, candidates: [] };

  const candidates = await getScanCandidates(run.scanId);
  return { scan: run, candidates };
}

/* ── Writes ─────────────────────────────────────────────── */

export async function createScanRun(triggeredBy = "user", meta?: {
  regime?: string;
  regimeData?: string;
  universeSize?: number;
}) {
  const [run] = await db
    .insert(scanRuns)
    .values({
      status: "RUNNING",
      triggeredBy,
      regime: meta?.regime,
      regimeData: meta?.regimeData,
      universeSize: meta?.universeSize,
    })
    .returning();
  return run;
}

export async function completeScanRun(input: {
  scanId: string;
  status: "COMPLETED" | "FAILED" | "NO_TRADE";
  regime?: string;
  regimeData?: string;
  noTradeReason?: string;
  qualifiedCount?: number;
  universeSize?: number;
  scanDurationMs?: number;
  candidates?: ScanCandidateInput[];
}) {
  const {
    scanId,
    status,
    regime,
    regimeData,
    noTradeReason,
    qualifiedCount,
    universeSize,
    scanDurationMs,
    candidates = [],
  } = input;

  // Insert candidates
  if (candidates.length > 0) {
    await db.insert(scanResults).values(
      candidates.map((c) => ({
        scanId,
        symbol: c.symbol,
        companyName: c.companyName,
        score: c.score,
        rank: c.rank,
        setupType: c.setupType,
        currentPrice: c.currentPrice?.toString(),
        entryZone: c.entryZone,
        stopArea: c.stopArea,
        targetArea: c.targetArea,
        rewardToRisk: c.rewardToRisk?.toString(),
        volumeSignal: c.volumeSignal,
        relativeStrength: c.relativeStrength,
        sector: c.sector,
        earningsDays: c.earningsDays,
        scansMatched: c.scansMatched,
        riskNote: c.riskNote,
        trendStatus: c.trendStatus,
        actionQueue: c.actionQueue,
        baseScore: c.baseScore,
        sepaPassCount: c.sepaPassCount,
        pivotPrice: c.pivotPrice?.toString(),
        distanceToPivot: c.distanceToPivot?.toString(),
        setupReasoning: c.setupReasoning,
        dataTimestamp: c.dataTimestamp ? new Date(c.dataTimestamp) : undefined,
      }))
    );
  }

  const [updated] = await db
    .update(scanRuns)
    .set({
      status,
      regime,
      regimeData,
      candidateCount: candidates.length,
      qualifiedCount,
      universeSize,
      noTradeReason,
      scanDurationMs,
      completedAt: new Date(),
    })
    .where(eq(scanRuns.scanId, scanId))
    .returning();

  return updated;
}

/** Submit full scan results — completes the latest RUNNING record, or creates a new one */
export async function submitScanResults(input: ScanRunInput) {
  const latest = await getLatestScan();
  const scanId =
    latest && latest.status === "RUNNING"
      ? latest.scanId
      : (await createScanRun(input.triggeredBy ?? "agent")).scanId;

  return completeScanRun({
    scanId,
    status: input.status === "RUNNING" ? "COMPLETED" : input.status,
    regime: input.regime,
    regimeData: input.regimeData,
    noTradeReason: input.noTradeReason,
    qualifiedCount: input.qualifiedCount,
    scanDurationMs: input.scanDurationMs,
    candidates: input.candidates,
  });
}

/** Insert a single candidate result (used during per-stock sequential scan) */
export async function insertSingleCandidate(scanId: string, c: ScanCandidateInput) {
  const [inserted] = await db
    .insert(scanResults)
    .values({
      scanId,
      symbol: c.symbol,
      companyName: c.companyName,
      score: c.score,
      rank: c.rank,
      setupType: c.setupType,
      currentPrice: c.currentPrice?.toString(),
      entryZone: c.entryZone,
      stopArea: c.stopArea,
      targetArea: c.targetArea,
      rewardToRisk: c.rewardToRisk?.toString(),
      volumeSignal: c.volumeSignal,
      relativeStrength: c.relativeStrength,
      sector: c.sector,
      earningsDays: c.earningsDays,
      scansMatched: c.scansMatched,
      riskNote: c.riskNote,
      trendStatus: c.trendStatus,
      actionQueue: c.actionQueue,
      baseScore: c.baseScore,
      sepaPassCount: c.sepaPassCount,
      pivotPrice: c.pivotPrice?.toString(),
      distanceToPivot: c.distanceToPivot?.toString(),
      setupReasoning: c.setupReasoning,
      dataTimestamp: c.dataTimestamp ? new Date(c.dataTimestamp) : undefined,
    })
    .returning();
  return inserted;
}

/** Mark a scan run as FAILED */
export async function failScanRun(scanId: string, reason: string) {
  const [updated] = await db
    .update(scanRuns)
    .set({
      status: "FAILED",
      noTradeReason: reason,
      completedAt: new Date(),
    })
    .where(eq(scanRuns.scanId, scanId))
    .returning();
  return updated;
}
