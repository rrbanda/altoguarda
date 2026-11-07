/**
 * GET /api/risk/history — time-series risk snapshots for charts
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { riskSnapshots } from "@/db/schema";
import { gte } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const days = Math.min(
    parseInt(req.nextUrl.searchParams.get("days") ?? "90", 10),
    365
  );

  const since = new Date();
  since.setDate(since.getDate() - days);

  const snapshots = await db
    .select({
      capturedAt: riskSnapshots.capturedAt,
      equity: riskSnapshots.equity,
      peakEquity: riskSnapshots.peakEquity,
      heat: riskSnapshots.heat,
      heatLimit: riskSnapshots.heatLimit,
      drawdownPct: riskSnapshots.drawdownPct,
      dailyPnl: riskSnapshots.dailyPnl,
      positionCount: riskSnapshots.positionCount,
      regime: riskSnapshots.regime,
      buyingPower: riskSnapshots.buyingPower,
      breakerDailyLoss: riskSnapshots.breakerDailyLoss,
      breakerDrawdown: riskSnapshots.breakerDrawdown,
      breakerHeat: riskSnapshots.breakerHeat,
      breakerPositions: riskSnapshots.breakerPositions,
    })
    .from(riskSnapshots)
    .where(gte(riskSnapshots.capturedAt, since))
    .orderBy(riskSnapshots.capturedAt)
    .limit(days * 30);

  return NextResponse.json({ snapshots, days });
}
