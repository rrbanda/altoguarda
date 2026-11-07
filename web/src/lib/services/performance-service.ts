/**
 * Performance Service — compute stats from closed positions
 *
 * Metrics: win rate, avg R, median R, profit factor, expectancy,
 * Sharpe / Sortino (R-based), max drawdown (cumulative R),
 * by setup type, by regime, by month.
 */

import { db } from "@/lib/db";
import { positions, tradeReflections } from "@/db/schema";
import { eq, desc, asc } from "drizzle-orm";

export interface PerformanceStats {
  totalTrades: number;
  winRate: number;
  avgRMultiple: number;
  medianR: number;
  profitFactor: number;
  expectancy: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number;
  maxDrawdownDuration: number;
  maxConsecutiveLosses: number;
  avgHoldingDays: number;
  bestTrade: { symbol: string; rMultiple: number } | null;
  worstTrade: { symbol: string; rMultiple: number } | null;
  totalRealizedPnl: number;
  grossProfit: number;
  grossLoss: number;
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
  quantity: number;
  pnl: number;
  holdingDays: number;
  exitReason: string | null;
  regimeAtEntry: string;
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function computeStdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function computeDownsideDev(values: number[]): number {
  const downside = values.filter((v) => v < 0);
  if (downside.length < 2) return 0;
  const variance =
    downside.reduce((sum, v) => sum + v ** 2, 0) / (downside.length - 1);
  return Math.sqrt(variance);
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
      medianR: 0,
      profitFactor: 0,
      expectancy: 0,
      sharpeRatio: 0,
      sortinoRatio: 0,
      maxDrawdown: 0,
      maxDrawdownDuration: 0,
      maxConsecutiveLosses: 0,
      avgHoldingDays: 0,
      bestTrade: null,
      worstTrade: null,
      totalRealizedPnl: 0,
      grossProfit: 0,
      grossLoss: 0,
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
      quantity: p.quantity,
      pnl: (exitPrice - entryPrice) * p.quantity,
    };
  });

  // Sort by exit date for sequential calculations (drawdown, streaks)
  trades.sort((a, b) => {
    const dateA = a.exitDate || a.entryDate;
    const dateB = b.exitDate || b.entryDate;
    return new Date(dateA).getTime() - new Date(dateB).getTime();
  });

  const wins = trades.filter((t) => t.rMultiple > 0);
  const losses = trades.filter((t) => t.rMultiple <= 0);

  const rValues = trades.map((t) => t.rMultiple);
  const totalR = rValues.reduce((sum, r) => sum + r, 0);
  const avgR = trades.length > 0 ? totalR / trades.length : 0;

  // Profit factor (R-based)
  const grossProfitR = wins.reduce((sum, t) => sum + t.rMultiple, 0);
  const grossLossR = Math.abs(
    losses.reduce((sum, t) => sum + t.rMultiple, 0)
  );

  // Dollar-based gross profit/loss
  const grossProfit = wins.reduce((sum, t) => sum + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0));

  // Median R
  const medianR = computeMedian(rValues);

  // Sharpe (R-based): mean(R) / stddev(R)
  const rStdDev = computeStdDev(rValues, avgR);
  const sharpeRatio = rStdDev > 0 ? avgR / rStdDev : 0;

  // Sortino (R-based): mean(R) / downside deviation
  const downsideDev = computeDownsideDev(rValues);
  const sortinoRatio = downsideDev > 0 ? avgR / downsideDev : 0;

  // Max drawdown in cumulative R
  let cumulativeR = 0;
  let peakR = 0;
  let peakDate = trades[0]?.exitDate || trades[0]?.entryDate || "";
  let maxDD = 0;
  let maxDDDuration = 0;

  for (const t of trades) {
    cumulativeR += t.rMultiple;
    const tradeDate = t.exitDate || t.entryDate;

    if (cumulativeR >= peakR) {
      peakR = cumulativeR;
      peakDate = tradeDate;
    }

    const dd = peakR - cumulativeR;
    if (dd > maxDD) {
      maxDD = dd;
      if (peakDate && tradeDate) {
        maxDDDuration = Math.ceil(
          (new Date(tradeDate).getTime() - new Date(peakDate).getTime()) /
            (1000 * 60 * 60 * 24)
        );
      }
    }
  }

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

  // Best / worst trade by R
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
    avgRMultiple: avgR,
    medianR,
    profitFactor:
      grossLossR > 0
        ? grossProfitR / grossLossR
        : grossProfitR > 0
          ? Infinity
          : 0,
    expectancy: avgR,
    sharpeRatio,
    sortinoRatio,
    maxDrawdown: maxDD,
    maxDrawdownDuration: maxDDDuration,
    maxConsecutiveLosses: maxConsecLosses,
    avgHoldingDays:
      trades.length > 0
        ? trades.reduce((s, t) => s + t.holdingDays, 0) / trades.length
        : 0,
    bestTrade,
    worstTrade,
    totalRealizedPnl: trades.reduce((s, t) => s + t.pnl, 0),
    grossProfit,
    grossLoss,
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
    .orderBy(desc(positions.exitDate))
    .limit(limit);

  return closedPositions.map((p) => {
    const entryPrice = parseFloat(p.avgEntryPrice);
    const exitPrice = p.exitPrice ? parseFloat(p.exitPrice) : entryPrice;
    return {
      symbol: p.symbol,
      setupType: p.setupType,
      entryDate: p.entryDate,
      exitDate: p.exitDate,
      entryPrice: p.avgEntryPrice,
      exitPrice: p.exitPrice,
      rMultiple: p.rMultiple,
      quantity: p.quantity,
      pnl: (exitPrice - entryPrice) * p.quantity,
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
    };
  });
}

export interface AlphaStats {
  portfolioReturnPct: number;
  benchmarkReturnPct: number;
  alphaPct: number;
  tradeCount: number;
  series: { date: string; portfolio: number; benchmark: number }[];
}

export async function computeAlphaStats(): Promise<AlphaStats> {
  const settled = await db
    .select()
    .from(tradeReflections)
    .where(eq(tradeReflections.status, "SETTLED"))
    .orderBy(asc(tradeReflections.exitDate));

  if (settled.length === 0) {
    return {
      portfolioReturnPct: 0,
      benchmarkReturnPct: 0,
      alphaPct: 0,
      tradeCount: 0,
      series: [],
    };
  }

  let cumPortfolio = 0;
  let cumBenchmark = 0;
  const series: AlphaStats["series"] = [];

  for (const r of settled) {
    const raw = r.rawReturn ? parseFloat(r.rawReturn) : 0;
    const bench = r.benchmarkReturn ? parseFloat(r.benchmarkReturn) : 0;
    cumPortfolio += raw;
    cumBenchmark += bench;
    series.push({
      date: r.exitDate ?? r.tradeDate,
      portfolio: Math.round(cumPortfolio * 10000) / 100,
      benchmark: Math.round(cumBenchmark * 10000) / 100,
    });
  }

  const portfolioReturnPct = Math.round(cumPortfolio * 10000) / 100;
  const benchmarkReturnPct = Math.round(cumBenchmark * 10000) / 100;

  return {
    portfolioReturnPct,
    benchmarkReturnPct,
    alphaPct: Math.round((portfolioReturnPct - benchmarkReturnPct) * 100) / 100,
    tradeCount: settled.length,
    series,
  };
}
