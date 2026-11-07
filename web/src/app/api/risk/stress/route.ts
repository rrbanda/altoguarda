/**
 * GET /api/risk/stress — stress test scenarios
 *
 * Computes: all-stops-hit max loss, market drop impact (-3%, -5%, -10%)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import { db } from "@/lib/db";
import { positions as positionsTable } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const [balances, brokerPositions] = await Promise.all([
      broker.getBalances(),
      broker.getPositions(),
    ]);

    const localPositions = await db
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.status, "OPEN"));

    // All stops hit scenario
    let allStopsLoss = 0;
    const perPositionStopLoss: Array<{
      symbol: string;
      loss: number;
      lossPct: number;
    }> = [];

    for (const p of localPositions) {
      const entry = parseFloat(p.avgEntryPrice);
      const stop = parseFloat(p.currentStop);
      const loss = Math.abs(entry - stop) * p.quantity;
      allStopsLoss += loss;
      perPositionStopLoss.push({
        symbol: p.symbol,
        loss: Math.round(loss * 100) / 100,
        lossPct:
          balances.equity > 0
            ? Math.round((loss / balances.equity) * 10000) / 100
            : 0,
      });
    }

    // Market drop scenarios
    const totalMarketValue = brokerPositions.reduce(
      (sum, p) => sum + (p.marketValue ?? 0),
      0
    );

    const drops = [3, 5, 10].map((pct) => {
      const dropAmount = totalMarketValue * (pct / 100);
      return {
        scenarioPct: pct,
        estimatedLoss: Math.round(dropAmount * 100) / 100,
        estimatedLossPct:
          balances.equity > 0
            ? Math.round((dropAmount / balances.equity) * 10000) / 100
            : 0,
        equityAfter: Math.round((balances.equity - dropAmount) * 100) / 100,
      };
    });

    return NextResponse.json({
      allStopsHit: {
        totalLoss: Math.round(allStopsLoss * 100) / 100,
        totalLossPct:
          balances.equity > 0
            ? Math.round((allStopsLoss / balances.equity) * 10000) / 100
            : 0,
        equityAfter:
          Math.round((balances.equity - allStopsLoss) * 100) / 100,
        perPosition: perPositionStopLoss,
      },
      marketDrops: drops,
      portfolio: {
        equity: Math.round(balances.equity * 100) / 100,
        totalMarketValue: Math.round(totalMarketValue * 100) / 100,
        positionCount: brokerPositions.length,
      },
    });
  } catch (err) {
    console.error("[risk/stress] Error:", err);
    return NextResponse.json(
      { error: "Stress test failed" },
      { status: 500 }
    );
  }
}
