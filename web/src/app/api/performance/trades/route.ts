/**
 * GET /api/performance/trades — closed trade results
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getTradeResults } from "@/lib/services/performance-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const limit = parseInt(
    req.nextUrl.searchParams.get("limit") ?? "100",
    10
  );

  try {
    const trades = await getTradeResults(limit);
    return NextResponse.json({ trades });
  } catch (err) {
    console.error("[performance] Trades error:", err);
    return NextResponse.json(
      { error: "Failed to fetch trade results" },
      { status: 500 }
    );
  }
}
