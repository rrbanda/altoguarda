/**
 * Discovery service — scan candidates CRUD
 *
 * Stores market scan results from the Hermes agent. The agent POSTs
 * candidates after running scan-market; the UI reads the latest scan.
 */

import { db } from "@/lib/db";
import { scanResults, scanRuns } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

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
  dataTimestamp?: string;
}

export interface ScanRunInput {
  status: "RUNNING" | "COMPLETED" | "FAILED" | "NO_TRADE";
  regime?: string;
  candidateCount?: number;
  noTradeReason?: string;
  triggeredBy?: string;
  candidates?: ScanCandidateInput[];
}

/* ── Reads ──────────────────────────────────────────────── */

/** Get the most recent completed scan run */
export async function getLatestScan() {
  const [run] = await db
    .select()
    .from(scanRuns)
    .orderBy(desc(scanRuns.startedAt))
    .limit(1);
  return run ?? null;
}

/** Get all scan runs (most recent first) */
export async function listScanRuns(limit = 10) {
  return db
    .select()
    .from(scanRuns)
    .orderBy(desc(scanRuns.startedAt))
    .limit(limit);
}

/** Get candidates for a specific scan */
export async function getScanCandidates(scanId: string) {
  return db
    .select()
    .from(scanResults)
    .where(eq(scanResults.scanId, scanId))
    .orderBy(scanResults.rank);
}

/** Get the latest scan with its candidates */
export async function getLatestScanWithCandidates() {
  const run = await getLatestScan();
  if (!run) return { scan: null, candidates: [] };

  const candidates = await getScanCandidates(run.scanId);
  return { scan: run, candidates };
}

/* ── Writes ─────────────────────────────────────────────── */

/** Create a new scan run (status: RUNNING) */
export async function createScanRun(triggeredBy = "user") {
  const [run] = await db
    .insert(scanRuns)
    .values({ status: "RUNNING", triggeredBy })
    .returning();
  return run;
}

/** Complete a scan run with candidates */
export async function completeScanRun(input: {
  scanId: string;
  status: "COMPLETED" | "FAILED" | "NO_TRADE";
  regime?: string;
  noTradeReason?: string;
  candidates?: ScanCandidateInput[];
}) {
  const { scanId, status, regime, noTradeReason, candidates = [] } = input;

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
        dataTimestamp: c.dataTimestamp ? new Date(c.dataTimestamp) : undefined,
      }))
    );
  }

  // Update scan run
  const [updated] = await db
    .update(scanRuns)
    .set({
      status,
      regime,
      candidateCount: candidates.length,
      noTradeReason,
      completedAt: new Date(),
    })
    .where(eq(scanRuns.scanId, scanId))
    .returning();

  return updated;
}

/** Submit a full scan — completes the latest RUNNING record, or creates a new one */
export async function submitScanResults(input: ScanRunInput) {
  // Try to find and complete the latest RUNNING scan instead of creating
  // a duplicate. The trigger route creates RUNNING records; the agent
  // posts results back here when done.
  const latest = await getLatestScan();
  const scanId =
    latest && latest.status === "RUNNING"
      ? latest.scanId
      : (await createScanRun(input.triggeredBy ?? "agent")).scanId;

  return completeScanRun({
    scanId,
    status: input.status === "RUNNING" ? "COMPLETED" : input.status,
    regime: input.regime,
    noTradeReason: input.noTradeReason,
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
