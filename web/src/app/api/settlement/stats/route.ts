/**
 * GET /api/settlement/stats — settlement + reflection statistics for the dashboard
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getSettlementStats } from "@/lib/services/settlement-service";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const stats = await getSettlementStats();
    return NextResponse.json(stats);
  } catch (err) {
    console.error("[settlement/stats] error:", err);
    return NextResponse.json(
      { error: "Failed to compute settlement stats" },
      { status: 500 }
    );
  }
}
