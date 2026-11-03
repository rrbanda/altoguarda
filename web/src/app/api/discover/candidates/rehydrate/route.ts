/**
 * POST /api/discover/candidates/rehydrate
 *
 * Recompute SEPA details, pivots, base scores, and deterministic
 * explanations for all active pipeline candidates from broker bars.
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { rehydrateActiveCandidates } from "@/lib/services/candidate-rehydrate";

export async function POST() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const result = await rehydrateActiveCandidates();
    return NextResponse.json(result);
  } catch (err) {
    console.error("[rehydrate] failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Rehydrate failed" },
      { status: 500 }
    );
  }
}
