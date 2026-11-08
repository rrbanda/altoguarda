/** Pure helpers for Analysis result JSON (testable without DB). */

export interface AnalysisResultPayload {
  symbol?: string;
  companyName?: string;
  convictionRating?: string;
  confidence?: string;
  timeHorizon?: string;
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: Record<string, unknown>;
  analystReports?: Record<string, unknown>;
  instrumentIdentity?: Record<string, unknown>;
  portfolioContextAtPlan?: Record<string, unknown>;
  pastLessonsUsed?: Record<string, unknown>[];
  analysisMetadata?: Record<string, unknown>;
  entryPrice?: number;
  stopPrice?: number;
  targetPrice?: number;
  setupType?: string;
  [key: string]: unknown;
}

export function extractAnalysisResultJson(
  text: string
): AnalysisResultPayload | null {
  if (!text) return null;
  const fence = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fence.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(fence[i][1].trim()) as AnalysisResultPayload;
      if (parsed && typeof parsed === "object" && "convictionRating" in parsed) {
        return parsed;
      }
    } catch {
      /* continue */
    }
  }
  const start = text.lastIndexOf("{");
  if (start < 0) return null;
  for (let end = text.length; end > start; end--) {
    const slice = text.slice(start, end).trim();
    if (!slice.endsWith("}")) continue;
    try {
      const parsed = JSON.parse(slice) as AnalysisResultPayload;
      if (parsed && typeof parsed === "object" && "convictionRating" in parsed) {
        return parsed;
      }
    } catch {
      /* continue */
    }
  }
  return null;
}

export function normalizeConviction(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const u = raw.trim().toUpperCase().replace(/\s+/g, "_");
  const map: Record<string, string> = {
    STRONG_BUY: "STRONG_BUY",
    BUY: "BUY",
    OVERWEIGHT: "BUY",
    HOLD: "HOLD",
    WAIT: "WAIT",
    SELL: "SELL",
    UNDERWEIGHT: "SELL",
    STRONG_SELL: "STRONG_SELL",
    AVOID_NEW_LONG: "AVOID_NEW_LONG",
    SHORT_CANDIDATE: "SHORT_CANDIDATE",
    REVIEW_EXISTING: "REVIEW_EXISTING",
    INCOMPLETE: "INCOMPLETE",
    REVIEW: "REVIEW",
  };
  return map[u] ?? null;
}
