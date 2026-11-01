/**
 * Performance Service — compute stats from closed positions
 *
 * Metrics: win rate, avg R, profit factor, expectancy, max drawdown,
 * Sharpe ratio (simplified), by setup type, by regime, by month.
 */

import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq } from "drizzle-orm";

export interface PerformanceStats {
  totalTrades: number;
  winRate: number;
  avgRMultiple: number;
  profitFactor: number;
  expectancy: number;
  maxConsecutiveLosses: number;
  avgHoldingDays: number;
  bestTrade: { symbol: string; rMultiple: number } | null;
  worstTrade: { symbol: string; rMultiple: number } | null;
  totalRealizedPnl: number;
  bySetupType: Record<string, SetupTypeStats>;
  byMonth: Record<string, MonthlyStats>;
}

export interface SetupTypeStats {
  count: number;
  winRate: number;
  avgR: number;
}

export interface MonthlyStats {
  count: number;
  totalR: number;
  winRate: number;
}

export interface TradeResult {
  symbol: string;
  setupType: string;
  entryDate: string;
  exitDate: string | null;
  entryPrice: string;
  exitPrice: string | null;
  rMultiple: string | null;
  holdingDays: number;
  exitReason: string | null;
  regimeAtEntry: string;
}

/** Compute performance stats from closed positions */
export async function computePerformanceStats(): Promise<PerformanceStats> {
  const closedPositions = await db
    .select()
    .from(positions)
    .where(eq(positions.status, "CLOSED"));

  if (closedPositions.length === 0) {
    return {
      totalTrades: 0,
      winRate: 0,
      avgRMultiple: 0,
      profitFactor: 0,
      expectancy: 0,
      maxConsecutiveLosses: 0,
      avgHoldingDays: 0,
      bestTrade: null,
      worstTrade: null,
      totalRealizedPnl: 0,
      bySetupType: {},
      byMonth: {},
    };
  }

  const trades = closedPositions.map((p) => {
    const rMultiple = p.rMultiple ? parseFloat(p.rMultiple) : 0;
    const entryPrice = parseFloat(p.avgEntryPrice);
    const exitPrice = p.exitPrice ? parseFloat(p.exitPrice) : entryPrice;
    const holdingDays =
      p.entryDate && p.exitDate
        ? Math.ceil(
            (new Date(p.exitDate).getTime() -
              new Date(p.entryDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0;

    return {
      symbol: p.symbol,
      setupType: p.setupType,
      entryDate: p.entryDate,
      exitDate: p.exitDate,
      rMultiple,
      entryPrice,
      exitPrice,
      holdingDays,
      exitReason: p.exitReason,
      regimeAtEntry: p.regimeAtEntry,
      pnl: (exitPrice - entryPrice) * p.quantity,
    };
  });

  const wins = trades.filter((t) => t.rMultiple > 0);
  const losses = trades.filter((t) => t.rMultiple <= 0);

  const totalR = trades.reduce((sum, t) => sum + t.rMultiple, 0);
  const grossProfit = wins.reduce((sum, t) => sum + t.rMultiple, 0);
  const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.rMultiple, 0));

  // Max consecutive losses
  let maxConsecLosses = 0;
  let currentStreak = 0;
  for (const t of trades) {
    if (t.rMultiple <= 0) {
      currentStreak++;
      maxConsecLosses = Math.max(maxConsecLosses, currentStreak);
    } else {
      currentStreak = 0;
    }
  }

  // Best / worst
  let bestTrade = null;
  let worstTrade = null;
  if (trades.length > 0) {
    const sorted = [...trades].sort((a, b) => b.rMultiple - a.rMultiple);
    bestTrade = {
      symbol: sorted[0].symbol,
      rMultiple: sorted[0].rMultiple,
    };
    worstTrade = {
      symbol: sorted[sorted.length - 1].symbol,
      rMultiple: sorted[sorted.length - 1].rMultiple,
    };
  }

  // By setup type
  const bySetupType: Record<string, SetupTypeStats> = {};
  for (const t of trades) {
    if (!bySetupType[t.setupType]) {
      bySetupType[t.setupType] = { count: 0, winRate: 0, avgR: 0 };
    }
    bySetupType[t.setupType].count++;
  }
  for (const type of Object.keys(bySetupType)) {
    const typeTrades = trades.filter((t) => t.setupType === type);
    const typeWins = typeTrades.filter((t) => t.rMultiple > 0);
    bySetupType[type].winRate =
      typeTrades.length > 0 ? typeWins.length / typeTrades.length : 0;
    bySetupType[type].avgR =
      typeTrades.length > 0
        ? typeTrades.reduce((s, t) => s + t.rMultiple, 0) / typeTrades.length
        : 0;
  }

  // By month
  const byMonth: Record<string, MonthlyStats> = {};
  for (const t of trades) {
    const month = t.exitDate?.slice(0, 7) ?? t.entryDate.slice(0, 7);
    if (!byMonth[month]) {
      byMonth[month] = { count: 0, totalR: 0, winRate: 0 };
    }
    byMonth[month].count++;
    byMonth[month].totalR += t.rMultiple;
  }
  for (const month of Object.keys(byMonth)) {
    const monthTrades = trades.filter(
      (t) => (t.exitDate?.slice(0, 7) ?? t.entryDate.slice(0, 7)) === month
    );
    const monthWins = monthTrades.filter((t) => t.rMultiple > 0);
    byMonth[month].winRate =
      monthTrades.length > 0 ? monthWins.length / monthTrades.length : 0;
  }

  return {
    totalTrades: trades.length,
    winRate: trades.length > 0 ? wins.length / trades.length : 0,
    avgRMultiple: trades.length > 0 ? totalR / trades.length : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    expectancy: trades.length > 0 ? totalR / trades.length : 0,
    maxConsecutiveLosses: maxConsecLosses,
    avgHoldingDays:
      trades.length > 0
        ? trades.reduce((s, t) => s + t.holdingDays, 0) / trades.length
        : 0,
    bestTrade,
    worstTrade,
    totalRealizedPnl: trades.reduce((s, t) => s + t.pnl, 0),
    bySetupType,
    byMonth,
  };
}

/** Get trade results list for performance page */
export async function getTradeResults(limit = 100): Promise<TradeResult[]> {
  const closedPositions = await db
    .select()
    .from(positions)
    .where(eq(positions.status, "CLOSED"))
    .limit(limit);

  return closedPositions.map((p) => ({
    symbol: p.symbol,
    setupType: p.setupType,
    entryDate: p.entryDate,
    exitDate: p.exitDate,
    entryPrice: p.avgEntryPrice,
    exitPrice: p.exitPrice,
    rMultiple: p.rMultiple,
    holdingDays:
      p.entryDate && p.exitDate
        ? Math.ceil(
            (new Date(p.exitDate).getTime() -
              new Date(p.entryDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0,
    exitReason: p.exitReason,
    regimeAtEntry: p.regimeAtEntry,
  }));
}
