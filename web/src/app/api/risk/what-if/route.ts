/**
 * POST /api/risk/what-if — scenario analysis for a hypothetical trade
 *
 * Given {symbol, entry, stop, shares?}, returns projected gate result,
 * heat impact, and circuit breakers.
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
  evaluateRiskGate,
  computePositionSize,
  DEFAULT_RISK_CONFIG,
} from "@/lib/services/risk-engine";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { getLatestConfig } from "@/lib/services/config-reader";

const PEAK_EQUITY_KEY = "risk:peak_equity";

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const { symbol, entry, stop } = body;

    if (!symbol || !entry || !stop || entry <= 0 || stop <= 0) {
      return NextResponse.json(
        { error: "symbol, entry, and stop are required" },
        { status: 400 }
      );
    }

    const broker = getBroker();
    const [balances, brokerPositions, regimeData, configData] =
      await Promise.all([
        broker.getBalances(),
        broker.getPositions(),
        getCurrentRegime(),
        getLatestConfig(),
      ]);

    const config = configData.config ?? DEFAULT_RISK_CONFIG;

    const localPositions = await db
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.status, "OPEN"));

    const currentHeat = computeHeat(
      localPositions.map((p) => ({
        quantity: p.quantity,
        avgEntryPrice: parseFloat(p.avgEntryPrice),
        currentStop: parseFloat(p.currentStop),
      })),
      balances.equity
    );

    const { totalPnl } = computeDailyPnl(brokerPositions);
    const concentration = computeConcentration(brokerPositions, balances.equity);

    let peakEquity = balances.equity;
    try {
      const stored = await redis.get(PEAK_EQUITY_KEY);
      if (stored) peakEquity = Math.max(parseFloat(stored), balances.equity);
    } catch { /* non-fatal */ }

    const drawdownPct =
      peakEquity > 0 ? (peakEquity - balances.equity) / peakEquity : 0;

    // Compute position size
    const sizing = computePositionSize({
      equity: balances.equity,
      entryPrice: entry,
      stopPrice: stop,
      regime: regimeData.regime,
      config,
    });

    const shares = body.shares ?? sizing.quantity;
    const riskPerShare = Math.abs(entry - stop);
    const proposalRisk = riskPerShare * shares;

    // Run risk gate
    const gateResult = evaluateRiskGate({
      proposalRisk,
      equity: balances.equity,
      currentHeat,
      regime: regimeData.regime,
      positionCount: brokerPositions.length,
      concentration,
      proposedSymbol: symbol,
      config,
      rewardToRisk: body.target
        ? (body.target - entry) / riskPerShare
        : undefined,
      tradeRiskPct: proposalRisk / balances.equity,
      dailyPnl: totalPnl,
      drawdownPct,
    });

    return NextResponse.json({
      scenario: {
        symbol,
        entry,
        stop,
        target: body.target ?? null,
        shares,
        riskAmount: Math.round(proposalRisk * 100) / 100,
        riskPct: Math.round((proposalRisk / balances.equity) * 10000) / 100,
      },
      sizing: {
        suggestedShares: sizing.quantity,
        riskAmount: Math.round(sizing.riskAmount * 100) / 100,
        riskPct: Math.round(sizing.riskPct * 10000) / 100,
      },
      gate: {
        decision: gateResult.decision,
        reasons: gateResult.reasons,
        checks: gateResult.checks,
        heatBefore: Math.round(gateResult.heat * 10000) / 100,
        heatAfter: Math.round(gateResult.heatAfter * 10000) / 100,
      },
      portfolio: {
        equity: Math.round(balances.equity * 100) / 100,
        currentHeat: Math.round(currentHeat * 10000) / 100,
        positionCount: brokerPositions.length,
        drawdownPct: Math.round(drawdownPct * 10000) / 100,
      },
    });
  } catch (err) {
    console.error("[risk/what-if] Error:", err);
    return NextResponse.json(
      { error: "Scenario analysis failed" },
      { status: 500 }
    );
  }
}
