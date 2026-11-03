/**
 * Analysis run persistence (OD-AN-03) + draft-proposal helper (OD-AN-01).
 */

import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { analysisRuns } from "@/db/schema";
import { createProposal } from "@/lib/services/proposal-service";
import { getDraftPlanConvictionBlock } from "@/lib/analysis/draft-plan-gate";
import { getServerTradingMode } from "@/lib/server/trading-mode";
import {
  type AnalysisResultPayload,
  extractAnalysisResultJson,
  normalizeConviction,
} from "@/lib/services/analysis-result-parse";

export type { AnalysisResultPayload };
export { extractAnalysisResultJson, normalizeConviction };

export type AnalysisRunStatus =
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "REVIEW";

export async function createAnalysisRun(input: {
  runId: string;
  symbol: string;
  setupType?: string;
  entryPriceHint?: number;
  stopPriceHint?: number;
  targetPriceHint?: number;
}) {
  const [row] = await db
    .insert(analysisRuns)
    .values({
      runId: input.runId,
      symbol: input.symbol.toUpperCase(),
      status: "RUNNING",
      setupType: input.setupType,
      entryPriceHint: input.entryPriceHint?.toString(),
      stopPriceHint: input.stopPriceHint?.toString(),
      targetPriceHint: input.targetPriceHint?.toString(),
    })
    .returning();
  return row;
}

export async function updateAnalysisRun(
  runId: string,
  patch: {
    status?: AnalysisRunStatus;
    convictionRating?: string | null;
    resultPayload?: AnalysisResultPayload | null;
    transcriptExcerpt?: string | null;
    completedPhases?: string[];
    errorMessage?: string | null;
    proposalId?: string | null;
    completedAt?: Date | null;
  }
) {
  const [row] = await db
    .update(analysisRuns)
    .set({
      ...(patch.status != null ? { status: patch.status } : {}),
      ...(patch.convictionRating !== undefined
        ? { convictionRating: patch.convictionRating }
        : {}),
      ...(patch.resultPayload !== undefined
        ? { resultPayload: patch.resultPayload }
        : {}),
      ...(patch.transcriptExcerpt !== undefined
        ? { transcriptExcerpt: patch.transcriptExcerpt }
        : {}),
      ...(patch.completedPhases !== undefined
        ? { completedPhases: patch.completedPhases }
        : {}),
      ...(patch.errorMessage !== undefined
        ? { errorMessage: patch.errorMessage }
        : {}),
      ...(patch.proposalId !== undefined ? { proposalId: patch.proposalId } : {}),
      ...(patch.completedAt !== undefined
        ? { completedAt: patch.completedAt }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(analysisRuns.runId, runId))
    .returning();
  return row ?? null;
}

export async function getAnalysisRun(runId: string) {
  const [row] = await db
    .select()
    .from(analysisRuns)
    .where(eq(analysisRuns.runId, runId));
  return row ?? null;
}

export async function listAnalysisRuns(opts?: {
  symbol?: string;
  limit?: number;
}) {
  const limit = opts?.limit ?? 50;
  if (opts?.symbol) {
    return db
      .select()
      .from(analysisRuns)
      .where(eq(analysisRuns.symbol, opts.symbol.toUpperCase()))
      .orderBy(desc(analysisRuns.startedAt))
      .limit(limit);
  }
  return db
    .select()
    .from(analysisRuns)
    .orderBy(desc(analysisRuns.startedAt))
    .limit(limit);
}

function parseLevel(
  ...vals: Array<number | string | null | undefined>
): number | null {
  for (const v of vals) {
    if (v == null || v === "") continue;
    const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[$,]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

/**
 * OD-AN-01: user-triggered proposal creation from a persisted analysis run.
 */
export async function draftProposalFromAnalysisRun(runId: string) {
  const run = await getAnalysisRun(runId);
  if (!run) {
    const err = new Error("Analysis run not found");
    (err as Error & { code?: string }).code = "NOT_FOUND";
    throw err;
  }
  if (run.proposalId) {
    return { proposalId: run.proposalId, alreadyExists: true as const };
  }

  const payload = (run.resultPayload ?? {}) as AnalysisResultPayload;
  const convictionRaw =
    run.convictionRating ?? payload.convictionRating ?? null;
  const tradingMode = getServerTradingMode();
  const convictionGate = getDraftPlanConvictionBlock({
    convictionRaw,
    tradingMode,
  });
  if (convictionGate.blocked) {
    const err = new Error(convictionGate.message);
    (err as Error & { code?: string }).code = convictionGate.code;
    throw err;
  }
  const conviction =
    normalizeConviction(convictionRaw) ?? normalizeConviction(payload.convictionRating);
  if (!conviction) {
    const err = new Error("Draft Plan requires BUY or STRONG_BUY (got none)");
    (err as Error & { code?: string }).code =
      tradingMode === "LIVE" ? "LIVE_CONVICTION_BLOCKED" : "CONVICTION_BLOCKED";
    throw err;
  }

  const entry = parseLevel(
    payload.entryPrice,
    run.entryPriceHint != null ? Number(run.entryPriceHint) : null
  );
  const stop = parseLevel(
    payload.stopPrice,
    run.stopPriceHint != null ? Number(run.stopPriceHint) : null
  );
  const target = parseLevel(
    payload.targetPrice,
    run.targetPriceHint != null ? Number(run.targetPriceHint) : null
  );

  if (entry == null || stop == null || target == null) {
    const err = new Error(
      "Missing entry/stop/target levels — re-run analysis with Discover plan context or include levels in the result JSON"
    );
    (err as Error & { code?: string }).code = "MISSING_LEVELS";
    throw err;
  }

  const riskPerShare = Math.abs(entry - stop);
  const quantity = Math.max(1, Math.floor(500 / Math.max(riskPerShare, 0.01)));

  const identity = payload.instrumentIdentity as
    | { companyName?: string }
    | undefined;

  const result = await createProposal({
    symbol: run.symbol,
    companyName:
      payload.companyName ?? identity?.companyName ?? undefined,
    side: "BUY",
    setupType:
      (payload.setupType as string) ||
      run.setupType ||
      "SEPA",
    entryPrice: entry,
    stopPrice: stop,
    targetPrice: target,
    quantity,
    rationale:
      (payload.debateSummary as string) ||
      `Drafted from analysis run ${runId} (${conviction})`,
    bullCase: payload.bullCase as string | undefined,
    bearCase: payload.bearCase as string | undefined,
    debateSummary: payload.debateSummary as string | undefined,
    riskAssessment: payload.riskAssessment,
    analystReports: payload.analystReports,
    confidence: payload.confidence as string | undefined,
    timeHorizon: payload.timeHorizon as string | undefined,
    convictionRating: conviction,
    instrumentIdentity: payload.instrumentIdentity,
    portfolioContextAtPlan: payload.portfolioContextAtPlan,
    pastLessonsUsed: payload.pastLessonsUsed,
    analysisMetadata: {
      ...(payload.analysisMetadata ?? {}),
      analysisRunId: runId,
      draftedBy: "web-od-an-01",
    },
  });

  await updateAnalysisRun(runId, { proposalId: result.proposalId });
  return { ...result, alreadyExists: false as const };
}
