/**
 * GET /api/analysis/runs?symbol=&limit=50
 * List persisted analysis runs (OD-AN-03).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listAnalysisRuns } from "@/lib/services/analysis-run-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol") ?? undefined;
  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);

  try {
    const runs = await listAnalysisRuns({ symbol, limit });
    return NextResponse.json({ runs });
  } catch (err) {
    console.error("[analysis/runs] list failed:", err);
    return NextResponse.json(
      { error: "Failed to list analysis runs" },
      { status: 500 }
    );
  }
}
