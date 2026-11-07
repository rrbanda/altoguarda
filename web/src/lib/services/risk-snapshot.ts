/**
 * Risk Snapshot — captures periodic portfolio risk state
 *
 * Called by background job every 15 minutes during market hours.
 * Persists to risk_snapshots table for equity curve, heat trend,
 * and drawdown history charts.
 */

import { db } from "@/lib/db";
import { riskSnapshots, positions as positionsTable } from "@/db/schema";
import { eq, desc, gte } from "drizzle-orm";
import { redis } from "@/lib/redis";
import { getBroker } from "@/lib/broker";
import {
  computeHeat,
  computeDailyPnl,
  computeConcentration,
  evaluateCircuitBreakers,
  getHeatLimit,
  DEFAULT_RISK_CONFIG,
  type CircuitBreaker,
} from "./risk-engine";
import { getCurrentRegime } from "./regime-classifier";
import { getLatestConfig } from "./config-reader";
import { logRiskEvent } from "./risk-events";
import { activateKillSwitch } from "./trading-gate";

const PEAK_EQUITY_KEY = "risk:peak_equity";
const LAST_REGIME_KEY = "risk:last_regime";

export interface SnapshotResult {
  equity: number;
  heat: number;
  drawdownPct: number;
  positionCount: number;
  regime: string;
  breakerChanges: Array<{ name: string; from: string; to: string }>;
  regimeChanged: boolean;
}

export async function captureRiskSnapshot(): Promise<SnapshotResult> {
  const broker = getBroker();
  const [balances, brokerPositions, regimeData, configData] = await Promise.all([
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

  const drawdownPct =
    peakEquity > 0 ? (peakEquity - balances.equity) / peakEquity : 0;

  const heatLimit = getHeatLimit(regimeData.regime, config);

  const circuitBreakers = evaluateCircuitBreakers({
    dailyPnl: totalPnl,
    equity: balances.equity,
    peakEquity,
    heat,
    regime: regimeData.regime,
    positionCount: brokerPositions.length,
    config,
  });

  const concentration = computeConcentration(brokerPositions, balances.equity);

  const positionDetails = localPositions.map((p) => ({
    symbol: p.symbol,
    heat:
      balances.equity > 0
        ? (Math.abs(parseFloat(p.avgEntryPrice) - parseFloat(p.currentStop)) *
            p.quantity) /
          balances.equity
        : 0,
    sector: p.sector ?? null,
    concentration: concentration.get(p.symbol) ?? 0,
  }));

  const sectorExposure: Record<string, number> = {};
  for (const p of localPositions) {
    const sector = p.sector ?? "Unknown";
    const conc = concentration.get(p.symbol) ?? 0;
    sectorExposure[sector] = (sectorExposure[sector] ?? 0) + conc;
  }

  const breakerMap: Record<string, string> = {};
  for (const b of circuitBreakers) {
    breakerMap[b.name] = b.status;
  }

  await db.insert(riskSnapshots).values({
    equity: balances.equity.toFixed(2),
    peakEquity: peakEquity.toFixed(2),
    heat: heat.toFixed(6),
    heatLimit: heatLimit.toFixed(6),
    dailyPnl: totalPnl.toFixed(2),
    dailyPnlPct: totalPnlPct.toFixed(6),
    drawdownPct: drawdownPct.toFixed(6),
    positionCount: brokerPositions.length,
    regime: regimeData.regime,
    buyingPower: balances.buyingPower?.toFixed(2) ?? null,
    breakerDailyLoss: breakerMap["Daily Loss"] ?? "OK",
    breakerDrawdown: breakerMap["Drawdown"] ?? "OK",
    breakerHeat: breakerMap["Portfolio Heat"] ?? "OK",
    breakerPositions: breakerMap["Position Count"] ?? "OK",
    positionDetails,
    sectorExposure,
  });

  // Detect breaker state changes vs previous snapshot
  const breakerChanges: Array<{ name: string; from: string; to: string }> = [];
  const prevSnapshot = await db
    .select()
    .from(riskSnapshots)
    .orderBy(desc(riskSnapshots.capturedAt))
    .limit(2);

  if (prevSnapshot.length >= 2) {
    const prev = prevSnapshot[1];
    const prevBreakers: Record<string, string> = {
      "Daily Loss": prev.breakerDailyLoss,
      Drawdown: prev.breakerDrawdown,
      "Portfolio Heat": prev.breakerHeat,
      "Position Count": prev.breakerPositions,
    };
    for (const b of circuitBreakers) {
      const prevStatus = prevBreakers[b.name];
      if (prevStatus && prevStatus !== b.status) {
        breakerChanges.push({ name: b.name, from: prevStatus, to: b.status });
        const severity =
          b.status === "TRIGGERED" ? "CRITICAL" : b.status === "WARNING" ? "WARNING" : "INFO";
        await logRiskEvent(
          b.status === "TRIGGERED" ? "BREAKER_TRIGGERED" : "BREAKER_WARNING",
          { breaker: b.name, from: prevStatus, to: b.status, current: b.current, limit: b.limit },
          { severity }
        );
      }
    }
  }

  // Drawdown auto-response: activate kill switch at hard stop threshold
  if (drawdownPct >= config.drawdownHardStopPct) {
    try {
      await activateKillSwitch();
      await logRiskEvent(
        "KILL_SWITCH",
        {
          action: "auto_activated",
          trigger: "drawdown_hard_stop",
          drawdownPct: Math.round(drawdownPct * 10000) / 100,
          threshold: Math.round(config.drawdownHardStopPct * 10000) / 100,
        },
        { severity: "CRITICAL" }
      );
      console.log(
        `[risk-snapshot] Kill switch auto-activated: drawdown ${(drawdownPct * 100).toFixed(1)}% >= ${(config.drawdownHardStopPct * 100).toFixed(1)}% hard stop`
      );
    } catch (err) {
      console.error("[risk-snapshot] Failed to auto-activate kill switch:", err);
    }
  }

  // Detect regime changes
  let regimeChanged = false;
  try {
    const lastRegime = await redis.get(LAST_REGIME_KEY);
    if (lastRegime && lastRegime !== regimeData.regime) {
      regimeChanged = true;
      await logRiskEvent(
        "REGIME_CHANGE",
        { from: lastRegime, to: regimeData.regime },
        { severity: "WARNING" }
      );
    }
    await redis.set(LAST_REGIME_KEY, regimeData.regime);
  } catch { /* non-fatal */ }

  return {
    equity: balances.equity,
    heat,
    drawdownPct,
    positionCount: brokerPositions.length,
    regime: regimeData.regime,
    breakerChanges,
    regimeChanged,
  };
}

export async function getSnapshotHistory(
  days: number = 90
): Promise<Array<typeof riskSnapshots.$inferSelect>> {
  const since = new Date();
  since.setDate(since.getDate() - days);

  return db
    .select()
    .from(riskSnapshots)
    .where(gte(riskSnapshots.capturedAt, since))
    .orderBy(riskSnapshots.capturedAt)
    .limit(days * 30);
}
