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

const VALID_STAGES: CandidateStage[] = ["WATCHLIST", "ON_DECK", "ACTIONABLE"];

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const stage = req.nextUrl.searchParams.get("stage")?.toUpperCase() as CandidateStage | null;

  try {
    if (stage && VALID_STAGES.includes(stage)) {
      const candidates = await getCandidatesByStage(stage);
      return NextResponse.json({ stage, candidates, count: candidates.length });
    }

    // No stage filter — return all active candidates grouped
    const [candidates, counts] = await Promise.all([
      getActiveCandidates(),
      getPipelineCounts(),
    ]);

    const grouped = {
      watchlist: candidates.filter((c) => c.stage === "WATCHLIST"),
      onDeck: candidates.filter((c) => c.stage === "ON_DECK"),
      actionable: candidates.filter((c) => c.stage === "ACTIONABLE"),
    };

    return NextResponse.json({ candidates: grouped, counts });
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
