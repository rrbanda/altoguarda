/**
 * GET  /api/discover/candidates?stage=WATCHLIST  — list candidates by stage
 * POST /api/discover/candidates                   — add a candidate manually
 *
 * Refs: feature-discovery.md §1, candidate-service.ts
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getCandidatesByStage,
  getActiveCandidates,
  getPipelineCounts,
  addCandidate,
  type CandidateStage,
} from "@/lib/services/candidate-service";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { setupMatchesStrategy, isMechanical } from "@/lib/strategy-templates";

const VALID_STAGES: CandidateStage[] = ["WATCHLIST", "ON_DECK", "ACTIONABLE"];

function annotateStrategy<T extends { setupType: string | null }>(
  candidates: T[],
  strategyId: string,
): (T & { isOnStrategy: boolean })[] {
  return candidates.map((c) => ({
    ...c,
    isOnStrategy: !c.setupType || setupMatchesStrategy(c.setupType, strategyId),
  }));
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const stage = req.nextUrl.searchParams.get("stage")?.toUpperCase() as CandidateStage | null;

  try {
    const plan = await getTradingPlan();
    const strategyId = plan.strategy;

    if (stage && VALID_STAGES.includes(stage)) {
      const candidates = annotateStrategy(await getCandidatesByStage(stage), strategyId);
      return NextResponse.json({ stage, candidates, count: candidates.length, strategyId });
    }

    const [candidates, counts] = await Promise.all([
      getActiveCandidates(),
      getPipelineCounts(),
    ]);

    const annotated = annotateStrategy(candidates, strategyId);
    const automationLevel = plan.automationLevel;

    if (isMechanical(automationLevel)) {
      return NextResponse.json({
        automationLevel,
        candidates: { results: annotated },
        counts,
        strategyId,
      });
    }

    const grouped = {
      watchlist: annotated.filter((c) => c.stage === "WATCHLIST"),
      onDeck: annotated.filter((c) => c.stage === "ON_DECK"),
      actionable: annotated.filter((c) => c.stage === "ACTIONABLE"),
    };

    return NextResponse.json({ automationLevel, candidates: grouped, counts, strategyId });
  } catch (err) {
    console.error("[candidates] GET error:", err);
    return NextResponse.json({ error: "Failed to load candidates" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    if (!body.symbol || typeof body.symbol !== "string") {
      return NextResponse.json({ error: "symbol is required" }, { status: 400 });
    }

    const candidate = await addCandidate({
      symbol: body.symbol.toUpperCase(),
      companyName: body.companyName,
      score: body.score ?? 0,
      baseScore: body.baseScore,
      sepaPassCount: body.sepaPassCount,
      setupType: body.setupType,
      currentPrice: body.currentPrice,
      sector: body.sector,
      sources: ["manual"],
    });

    return NextResponse.json(candidate, { status: 201 });
  } catch (err) {
    console.error("[candidates] POST error:", err);
    return NextResponse.json({ error: "Failed to add candidate" }, { status: 500 });
  }
}
