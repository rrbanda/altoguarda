/**
 * GET    /api/analysis/runs/:runId
 * DELETE /api/analysis/runs/:runId
 */

import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { analysisRuns } from "@/db/schema";
import { getAnalysisRun } from "@/lib/services/analysis-run-service";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ runId: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { runId } = await ctx.params;
  const run = await getAnalysisRun(runId);
  if (!run) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json(run);
}

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ runId: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { runId } = await ctx.params;
  const [deleted] = await db
    .delete(analysisRuns)
    .where(eq(analysisRuns.runId, runId))
    .returning({ runId: analysisRuns.runId });

  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, runId });
}
