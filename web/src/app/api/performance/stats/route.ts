/**
 * GET /api/performance/stats — computed performance metrics
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { computePerformanceStats } from "@/lib/services/performance-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const stats = await computePerformanceStats();
    return NextResponse.json(stats);
  } catch (err) {
    console.error("[performance] Stats error:", err);
    return NextResponse.json(
      { error: "Failed to compute performance stats" },
      { status: 500 }
    );
  }
}
