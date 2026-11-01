/**
 * GET /api/risk
 * Returns risk summary + circuit breakers + regime
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import { db } from "@/lib/db";
import { positions as positionsTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { redis } from "@/lib/redis";
import {
  computeHeat,
  computeDailyPnl,
  computeConcentration,
  evaluateCircuitBreakers,
  DEFAULT_RISK_CONFIG,
} from "@/lib/services/risk-engine";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { getLatestConfig } from "@/lib/services/config-reader";

const PEAK_EQUITY_KEY = "risk:peak_equity";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const broker = getBroker();
    const [balances, brokerPositions, regimeData, configData] =
      await Promise.all([
        broker.getBalances(),
        broker.getPositions(),
        getCurrentRegime(),
        getLatestConfig(),
      ]);

    // Get local positions for heat computation (they have stop prices)
    const localPositions = await db
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.status, "OPEN"));

    // Compute heat from local positions (with stops)
    const heat = computeHeat(
      localPositions.map((p) => ({
        quantity: p.quantity,
        avgEntryPrice: parseFloat(p.avgEntryPrice),
        currentStop: parseFloat(p.currentStop),
      })),
      balances.equity
    );

    // Daily P&L from broker positions
    const { totalPnl, totalPnlPct } = computeDailyPnl(brokerPositions);

    // Peak equity tracking
    let peakEquity = balances.equity;
    try {
      const stored = await redis.get(PEAK_EQUITY_KEY);
      if (stored) {
        peakEquity = Math.max(parseFloat(stored), balances.equity);
      }
      await redis.set(PEAK_EQUITY_KEY, peakEquity.toString());
    } catch {
      // Non-fatal
    }

    // Concentration
    const concentration = computeConcentration(
      brokerPositions,
      balances.equity
    );

    // Circuit breakers
    const circuitBreakers = evaluateCircuitBreakers({
      dailyPnl: totalPnl,
      equity: balances.equity,
      peakEquity,
      heat,
      regime: regimeData.regime,
      positionCount: brokerPositions.length,
      config: configData.config,
    });

    // Largest position
    let largestPosition = null;
    let maxConc = 0;
    for (const [symbol, pct] of concentration) {
      if (pct > maxConc) {
        maxConc = pct;
        largestPosition = { symbol, pct: Math.round(pct * 10000) / 100 };
      }
    }

    return NextResponse.json({
      summary: {
        heat: Math.round(heat * 10000) / 100,
        heatLimit:
          Math.round(
            (configData.config.maxHeatNormal ?? DEFAULT_RISK_CONFIG.maxHeatNormal) * 10000
          ) / 100,
        dailyPnl: Math.round(totalPnl * 100) / 100,
        dailyPnlPct: Math.round(totalPnlPct * 100) / 100,
        drawdownPct:
          Math.round(
            (peakEquity > 0
              ? ((peakEquity - balances.equity) / peakEquity) * 100
              : 0) * 100
          ) / 100,
        positionCount: brokerPositions.length,
        maxPositions: configData.config.maxPositions,
        largestPosition,
      },
      circuitBreakers,
      regime: regimeData,
      configVersion: configData.version,
    });
  } catch (err) {
    console.error("[risk] Computation error:", err);
    return NextResponse.json(
      { error: "Failed to compute risk" },
      { status: 500 }
    );
  }
}
