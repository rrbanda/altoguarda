/**
 * Map a persisted analysis_runs row into the Analysis page view model.
 */

import type { PersistedAnalysisRun } from "@/lib/hooks/use-analysis";

export interface AnalysisViewEntry {
  runId: string;
  proposalId: string | null;
  symbol: string;
  companyName?: string;
  side: string;
  setupType: string;
  entryPrice: number | null;
  stopPrice: number | null;
  targetPrice: number | null;
  convictionRating?: string;
  confidence?: string;
  timeHorizon?: string;
  rationale?: string;
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: {
    aggressive?: {
      perspective: string;
      recommendation: string;
      reasoning: string;
      confidence?: string;
    };
    conservative?: {
      perspective: string;
      recommendation: string;
      reasoning: string;
      confidence?: string;
    };
    neutral?: {
      perspective: string;
      recommendation: string;
      reasoning: string;
      confidence?: string;
    };
    consensus?: string;
  };
  analystReports?: {
    technical?: { summary: string; signals?: string[]; score?: string };
    fundamental?: { summary: string; signals?: string[]; score?: string };
    sentiment?: { summary: string; signals?: string[]; score?: string };
    news?: { summary: string; signals?: string[]; score?: string };
  };
  instrumentIdentity?: {
    companyName: string;
    sector: string;
    industry: string;
    exchange: string;
    marketCap?: number;
  };
  pastLessonsUsed?: Array<{
    symbol: string;
    setupType: string;
    rMultiple: number;
    thesisOutcome: string;
    lesson: string;
  }>;
  status: string;
  createdAt: string;
  runStatus: string;
  errorMessage?: string | null;
  nextEarningsDate?: string | null;
  positionSizing?: string | null;
  conditions_to_monitor?: string | null;
  strategyAtTrigger?: string | null;
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[$,]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

export function runToAnalysisEntry(run: PersistedAnalysisRun): AnalysisViewEntry {
  const payload = (run.resultPayload ?? {}) as Record<string, unknown>;
  const identity = payload.instrumentIdentity as
    | AnalysisViewEntry["instrumentIdentity"]
    | undefined;

  return {
    runId: run.runId,
    proposalId: run.proposalId ?? null,
    symbol: run.symbol,
    companyName:
      (payload.companyName as string | undefined) ??
      identity?.companyName,
    side: "BUY",
    setupType:
      (payload.setupType as string | undefined) ||
      run.setupType ||
      "SEPA",
    entryPrice: num(payload.entryPrice ?? run.entryPriceHint),
    stopPrice: num(payload.stopPrice ?? run.stopPriceHint),
    targetPrice: num(payload.targetPrice ?? run.targetPriceHint),
    convictionRating: run.convictionRating ?? (payload.convictionRating as string | undefined),
    confidence: payload.confidence as string | undefined,
    timeHorizon: payload.timeHorizon as string | undefined,
    rationale: payload.debateSummary as string | undefined,
    bullCase: payload.bullCase as string | undefined,
    bearCase: payload.bearCase as string | undefined,
    debateSummary: payload.debateSummary as string | undefined,
    riskAssessment: payload.riskAssessment as AnalysisViewEntry["riskAssessment"],
    analystReports: payload.analystReports as AnalysisViewEntry["analystReports"],
    instrumentIdentity: identity,
    pastLessonsUsed: payload.pastLessonsUsed as AnalysisViewEntry["pastLessonsUsed"],
    status: run.status,
    createdAt: run.startedAt,
    runStatus: run.status,
    errorMessage: run.errorMessage,
    nextEarningsDate: (payload.nextEarningsDate as string | undefined) ?? null,
    positionSizing: (payload.positionSizing as string | undefined) ?? null,
    conditions_to_monitor: (payload.conditions_to_monitor as string | undefined) ?? null,
    strategyAtTrigger: (payload.strategyAtTrigger as string | undefined) ?? null,
  };
}

export function hasAnalysisContent(entry: AnalysisViewEntry): boolean {
  return Boolean(
    entry.analystReports ||
      entry.bullCase ||
      entry.debateSummary ||
      entry.riskAssessment ||
      entry.convictionRating
  );
}
