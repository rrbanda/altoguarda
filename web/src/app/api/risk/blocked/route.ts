import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getBlockedTrades,
  getBlockedTradeStats,
} from "@/lib/services/blocked-trades-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const limit = parseInt(
      req.nextUrl.searchParams.get("limit") ?? "50",
      10
    );

    const [trades, stats] = await Promise.all([
      getBlockedTrades(limit),
      getBlockedTradeStats(),
    ]);

    return NextResponse.json({ trades, stats });
  } catch (err) {
    console.error("[risk] Blocked trades error:", err);
    return NextResponse.json(
      { error: "Failed to load blocked trades" },
      { status: 500 }
    );
  }
}
