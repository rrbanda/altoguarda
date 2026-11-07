/**
 * GET /api/market/regime — the shared broker-tape regime snapshot.
 * Discover, risk, and proposals read this same row. The agent does not set it.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getDecisionRegime } from "@/lib/services/decision-regime";

export type { RegimeAssessment } from "@/lib/services/decision-regime";

export async function GET(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const regime = await getDecisionRegime();
    return NextResponse.json(regime);
  } catch (err) {
    console.error("[market/regime] Broker regime failed:", err);
    return NextResponse.json(
      { error: "Regime snapshot is unavailable" },
      { status: 503 }
    );
  }
}
