/**
 * POST /api/analysis/runs/:runId/draft-proposal
 * OD-AN-01 — user-gated proposal creation from a persisted analysis run.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getServerTradingMode } from "@/lib/server/trading-mode";
import { draftProposalFromAnalysisRun } from "@/lib/services/analysis-run-service";

export async function POST(
  _req: NextRequest,
  ctx: { params: Promise<{ runId: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { runId } = await ctx.params;
  if (!runId) {
    return NextResponse.json({ error: "runId required" }, { status: 400 });
  }

  try {
    const result = await draftProposalFromAnalysisRun(runId);
    return NextResponse.json({
      proposalId: result.proposalId,
      riskGateDecision:
        "riskGateDecision" in result ? result.riskGateDecision : undefined,
      alreadyExists: result.alreadyExists,
      tradingMode: getServerTradingMode(),
      message: result.alreadyExists
        ? "Proposal already exists for this analysis run"
        : "Draft proposal created — human approval still required before any order",
    });
  } catch (err) {
    const code = (err as Error & { code?: string }).code;
    const message = err instanceof Error ? err.message : "Draft failed";
    if (code === "NOT_FOUND") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (
      code === "CONVICTION_BLOCKED" ||
      code === "LIVE_CONVICTION_BLOCKED" ||
      code === "MISSING_LEVELS"
    ) {
      return NextResponse.json(
        { error: message, code, tradingMode: getServerTradingMode() },
        { status: 422 }
      );
    }
    console.error(`[analysis/draft-proposal] ${runId}:`, err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
