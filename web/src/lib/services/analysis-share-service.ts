import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { analysisRuns } from "@/db/schema";
import crypto from "crypto";

const SENSITIVE_KEYS = /^(portfolio|position|equity|account|heat|balance|buying_?power|cash)/i;

function sanitizePayload(payload: unknown): unknown {
  if (!payload || typeof payload !== "object") return payload;
  if (Array.isArray(payload)) return payload.map(sanitizePayload);

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.test(key)) continue;
    result[key] = typeof value === "object" ? sanitizePayload(value) : value;
  }
  return result;
}

export async function createShareToken(runId: string): Promise<string | null> {
  const [run] = await db
    .select({ runId: analysisRuns.runId, shareToken: analysisRuns.shareToken })
    .from(analysisRuns)
    .where(eq(analysisRuns.runId, runId))
    .limit(1);

  if (!run) return null;

  if (run.shareToken) return run.shareToken;

  const token = crypto.randomUUID();
  await db
    .update(analysisRuns)
    .set({ shareToken: token, sharedAt: new Date() })
    .where(eq(analysisRuns.runId, runId));

  return token;
}

export async function getSharedAnalysis(token: string) {
  const [run] = await db
    .select()
    .from(analysisRuns)
    .where(eq(analysisRuns.shareToken, token))
    .limit(1);

  if (!run) return null;

  return {
    symbol: run.symbol,
    setupType: run.setupType,
    convictionRating: run.convictionRating,
    resultPayload: sanitizePayload(run.resultPayload),
    transcriptExcerpt: run.transcriptExcerpt,
    completedPhases: run.completedPhases,
    completedAt: run.completedAt,
  };
}
