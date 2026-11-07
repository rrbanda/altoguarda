/**
 * GET /api/risk
 * Returns risk summary + circuit breakers + regime + per-position heat + sector + budget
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
  getHeatLimit,
  computePositionSize,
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

    const config = configData.config ?? DEFAULT_RISK_CONFIG;

    const localPositions = await db
      .select()
      .from(positionsTable)
      .where(eq(positionsTable.status, "OPEN"));

    const heat = computeHeat(
      localPositions.map((p) => ({
        quantity: p.quantity,
        avgEntryPrice: parseFloat(p.avgEntryPrice),
        currentStop: parseFloat(p.currentStop),
      })),
      balances.equity
    );

    const { totalPnl, totalPnlPct } = computeDailyPnl(brokerPositions);

    let peakEquity = balances.equity;
    try {
      const stored = await redis.get(PEAK_EQUITY_KEY);
      if (stored) {
        peakEquity = Math.max(parseFloat(stored), balances.equity);
      }
      await redis.set(PEAK_EQUITY_KEY, peakEquity.toString());
    } catch { /* non-fatal */ }

    const heatLimit = getHeatLimit(regimeData.regime, config);

    const concentration = computeConcentration(brokerPositions, balances.equity);

    const circuitBreakers = evaluateCircuitBreakers({
      dailyPnl: totalPnl,
      equity: balances.equity,
      peakEquity,
      heat,
      regime: regimeData.regime,
      positionCount: brokerPositions.length,
      config,
    });

    let largestPosition = null;
    let maxConc = 0;
    for (const [symbol, pct] of concentration) {
      if (pct > maxConc) {
        maxConc = pct;
        largestPosition = { symbol, pct: Math.round(pct * 10000) / 100 };
      }
    }

    const drawdownPct =
      peakEquity > 0
        ? Math.round(((peakEquity - balances.equity) / peakEquity) * 10000) / 100
        : 0;

    // Per-position heat breakdown (from local positions with stops)
    const positionHeat = localPositions.map((p) => {
      const entry = parseFloat(p.avgEntryPrice);
      const stop = parseFloat(p.currentStop);
      const riskPerShare = Math.abs(entry - stop);
      const posRisk = riskPerShare * p.quantity;
      const posHeatPct =
        balances.equity > 0
          ? Math.round((posRisk / balances.equity) * 10000) / 100
          : 0;
      const brokerPos = brokerPositions.find((bp) => bp.symbol === p.symbol);
      return {
        symbol: p.symbol,
        heatPct: posHeatPct,
        riskAmount: Math.round(posRisk * 100) / 100,
        entry,
        stop,
        current: brokerPos?.currentPrice ?? null,
        sector: p.sector ?? null,
        stopMethod: p.stopMethod,
        unrealizedPnl: brokerPos?.unrealizedPnl ?? null,
      };
    });

    // Sector exposure from local positions
    const sectorExposure: Record<string, { pct: number; count: number }> = {};
    for (const p of localPositions) {
      const sector = p.sector ?? "Unknown";
      const conc = concentration.get(p.symbol) ?? 0;
      if (!sectorExposure[sector]) {
        sectorExposure[sector] = { pct: 0, count: 0 };
      }
      sectorExposure[sector].pct += Math.round(conc * 10000) / 100;
      sectorExposure[sector].count += 1;
    }

    // Next trade budget
    const riskPct =
      regimeData.regime === "CAUTIOUS"
        ? config.riskPctCautious
        : config.riskPctRiskOn;
    const nextTradeBudget = Math.round(balances.equity * riskPct * 100) / 100;

    return NextResponse.json({
      summary: {
        heat: Math.round(heat * 10000) / 100,
        heatLimit: Math.round(heatLimit * 10000) / 100,
        dailyPnl: Math.round(totalPnl * 100) / 100,
        dailyPnlPct: Math.round(totalPnlPct * 100) / 100,
        drawdownPct,
        drawdownPausePct: Math.round(config.drawdownPausePct * 10000) / 100,
        drawdownHardStopPct: Math.round(config.drawdownHardStopPct * 10000) / 100,
        positionCount: brokerPositions.length,
        maxPositions: config.maxPositions,
        largestPosition,
        equity: Math.round(balances.equity * 100) / 100,
        peakEquity: Math.round(peakEquity * 100) / 100,
        buyingPower: Math.round((balances.buyingPower ?? 0) * 100) / 100,
        cash: Math.round((balances.cash ?? 0) * 100) / 100,
        unsettledCash: Math.round((balances.unsettledCash ?? 0) * 100) / 100,
        nextTradeBudget,
        nextTradeRiskPct: Math.round(riskPct * 10000) / 100,
        dailyLossLimitPct: Math.round(config.dailyLossLimitPct * 10000) / 100,
      },
      positionHeat,
      sectorExposure,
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
