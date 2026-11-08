/**
 * Deterministic scoring engine for swing-trade candidate evaluation.
 *
 * All scoring is computed from quantifiable data — same inputs always
 * produce the same output. The LLM enrichment layer (agent) adds
 * qualitative assessment separately.
 *
 * Scoring breakdown (0-100):
 *   Base score (deterministic, from bars):    0-55
 *     - MA alignment:                         0-20
 *     - Relative strength vs SPY:             0-15
 *     - Volume pattern:                       0-10
 *     - Trend quality:                        0-10
 *   Agent-provided scores:                    0-45
 *     - TradingView consensus:                0-30
 *     - Fundamental quality:                  0-15
 *
 * Refs: feature-discovery.md §3.3, strategy-spec.md, vcp-detection-algorithm.md
 */

import type { Bar } from "@/lib/broker/types";
import {
  getTemplateById,
  isCustomStrategy,
  setupMatchesStrategy,
  getStrategySepaRelaxations,
} from "@/lib/strategy-templates";

/* ── Types ──────────────────────────────────────────────── */

export interface SepaCheckResult {
  criteria: SepaCheck[];
  passCount: number;
  totalCount: number;
  passes: boolean;
}

export interface SepaCheck {
  id: number;
  label: string;
  passes: boolean;
  actual: string;
  threshold: string;
}

export interface BaseScoreResult {
  maAlignmentScore: number;
  relativeStrengthScore: number;
  volumePatternScore: number;
  trendQualityScore: number;
  totalBaseScore: number;
}

export interface DisqualificationResult {
  disqualified: boolean;
  reasons: string[];
}

export type ActionQueue =
  | "ACTIONABLE"
  | "SETTING_UP"
  | "EARLY_STAGE"
  | "EXTENDED"
  | "DAMAGED";

export interface PreFilterResult {
  symbol: string;
  passes: boolean;
  sepa: SepaCheckResult;
  disqualification: DisqualificationResult;
  baseScore: BaseScoreResult;
  rsi14: number;
  price: number;
  sma50: number;
  sma150: number;
  sma200: number;
  high52w: number;
  low52w: number;
  relativeStrength: number;
  volumeRatio: number;
}

/* ── Math Helpers ───────────────────────────────────────── */

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function computeRSI(closes: number[], period = 14): number {
  if (closes.length < period + 1) return 50;

  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses -= diff;
  }

  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

/**
 * Weighted multi-quarter relative strength vs SPY (IBD-style).
 *
 * Weights: 40% most recent quarter, 20% each prior quarter (4 quarters = 252 days).
 * Falls back to fewer quarters when history is short.
 * Returns 0-99 where the value reflects weighted relative outperformance vs SPY.
 */
function computeRelativeStrength(
  stockCloses: number[],
  spyCloses: number[],
  _period?: number
): number {
  const Q = 63; // ~1 quarter of trading days
  const minBars = Q; // at least one quarter required

  if (stockCloses.length < minBars || spyCloses.length < minBars) return 50;

  const quarters: { weight: number; stockRet: number; spyRet: number }[] = [];
  const weights = [0.4, 0.2, 0.2, 0.2]; // Q1 (recent) → Q4 (oldest)

  for (let qi = 0; qi < 4; qi++) {
    const endIdx = stockCloses.length - 1 - qi * Q;
    const startIdx = endIdx - Q;
    if (startIdx < 0 || endIdx < 0) break;
    if (startIdx >= spyCloses.length || endIdx >= spyCloses.length) break;

    const sStart = stockCloses[startIdx];
    const sEnd = stockCloses[endIdx];
    const spStart = spyCloses[startIdx];
    const spEnd = spyCloses[endIdx];
    if (sStart === 0 || spStart === 0) break;

    quarters.push({
      weight: weights[qi],
      stockRet: (sEnd - sStart) / sStart,
      spyRet: (spEnd - spStart) / spStart,
    });
  }

  if (quarters.length === 0) return 50;

  // Re-normalize weights to sum to 1 when fewer than 4 quarters available
  const totalWeight = quarters.reduce((s, q) => s + q.weight, 0);
  let weightedRelReturn = 0;
  for (const q of quarters) {
    const normalizedWeight = q.weight / totalWeight;
    weightedRelReturn += normalizedWeight * (q.stockRet - q.spyRet);
  }

  // Map to 0-99: -30% → 1, 0% → 50, +30% → 99
  const scaled = Math.round(50 + weightedRelReturn * (49 / 0.3));
  return Math.max(1, Math.min(99, scaled));
}

/* ── SEPA 8-Point Trend Template ───────────────────────── */

export function checkSepaTemplate(
  bars: Bar[],
  sepaPassOverride?: number,
  strategyId?: string,
): SepaCheckResult {
  if (bars.length < 200) {
    return {
      criteria: [],
      passCount: 0,
      totalCount: 8,
      passes: false,
    };
  }

  const closes = bars.map((b) => b.c);
  const highs = bars.map((b) => b.h);
  const lows = bars.map((b) => b.l);

  const current = closes[closes.length - 1];
  const sma50 = mean(closes.slice(-50));
  const sma150 = mean(closes.slice(-150));
  const sma200 = mean(closes.slice(-200));
  const sma200_1mo = mean(closes.slice(-220, -200));
  const high52w = Math.max(...highs.slice(-252));
  const low52w = Math.min(...lows.slice(-252));

  const relaxations = strategyId
    ? getStrategySepaRelaxations(strategyId)
    : null;
  const relaxedIds = new Set(relaxations?.relaxCriteria ?? []);

  const criteria: SepaCheck[] = [
    {
      id: 1,
      label: "Price > 150 SMA",
      passes: current > sma150,
      actual: `$${current.toFixed(2)}`,
      threshold: `> $${sma150.toFixed(2)}`,
    },
    {
      id: 2,
      label: "Price > 200 SMA",
      passes: current > sma200,
      actual: `$${current.toFixed(2)}`,
      threshold: `> $${sma200.toFixed(2)}`,
    },
    {
      id: 3,
      label: "150 SMA > 200 SMA",
      passes: sma150 > sma200,
      actual: `$${sma150.toFixed(2)}`,
      threshold: `> $${sma200.toFixed(2)}`,
    },
    {
      id: 4,
      label: "200 SMA trending up ≥ 1 month",
      passes: sma200 > sma200_1mo,
      actual: `$${sma200.toFixed(2)}`,
      threshold: `> $${sma200_1mo.toFixed(2)} (1mo ago)`,
    },
    {
      id: 5,
      label: "50 SMA > 150 & 200 SMA",
      passes: sma50 > sma150 && sma50 > sma200,
      actual: `$${sma50.toFixed(2)}`,
      threshold: `> $${Math.max(sma150, sma200).toFixed(2)}`,
    },
    {
      id: 6,
      label: "Price > 50 SMA",
      passes: current > sma50,
      actual: `$${current.toFixed(2)}`,
      threshold: `> $${sma50.toFixed(2)}`,
    },
    {
      id: 7,
      label: "≥ 25% above 52-week low",
      passes: current >= low52w * 1.25,
      actual: `+${(((current - low52w) / low52w) * 100).toFixed(1)}%`,
      threshold: `≥ 25% above $${low52w.toFixed(2)}`,
    },
    {
      id: 8,
      label: "Within 25% of 52-week high",
      passes: current >= high52w * 0.75,
      actual: `${(((current - high52w) / high52w) * 100).toFixed(1)}%`,
      threshold: `≥ -25% from $${high52w.toFixed(2)}`,
    },
  ];

  for (const c of criteria) {
    if (relaxedIds.has(c.id) && !c.passes) {
      c.passes = true;
      c.label += " (relaxed for strategy)";
    }
  }

  const passCount = criteria.filter((c) => c.passes).length;
  const required = sepaPassOverride ?? relaxations?.sepaPassOverride ?? 5;

  return {
    criteria,
    passCount,
    totalCount: 8,
    passes: passCount >= required,
  };
}

/* ── Disqualification Filters ──────────────────────────── */

/** Swing-trading floors — reject penny / illiquid names from Discover. */
export const MIN_SWING_PRICE = 5;
export const MIN_AVG_VOLUME_50 = 200_000;
/** Pivot further than this from price is not actionable structure. */
export const MAX_ABS_PIVOT_DISTANCE_PCT = 35;

export interface DisqualificationOverrides {
  minSwingPrice?: number;
  minAvgVolume50?: number;
  earningsBlackoutDays?: number;
}

export function checkDisqualifications(
  bars: Bar[],
  rsi: number,
  earningsDays: number | null,
  overrides?: DisqualificationOverrides,
  strategyId?: string,
): DisqualificationResult {
  const reasons: string[] = [];
  const minPrice = overrides?.minSwingPrice ?? MIN_SWING_PRICE;
  const minVol = overrides?.minAvgVolume50 ?? MIN_AVG_VOLUME_50;
  const blackout = overrides?.earningsBlackoutDays ?? 3;

  if (bars.length < 200) {
    reasons.push("Insufficient price history (need 200+ days)");
    return { disqualified: true, reasons };
  }

  const closes = bars.map((b) => b.c);
  const volumes = bars.map((b) => b.v);
  const sma50 = mean(closes.slice(-50));
  const sma200 = mean(closes.slice(-200));
  const sma200_1mo = mean(closes.slice(-220, -200));
  const price = closes[closes.length - 1];
  const avgVol50 = mean(volumes.slice(-50));

  if (!(price >= minPrice)) {
    reasons.push(
      `Price $${price.toFixed(2)} below $${minPrice} swing minimum`
    );
  }

  if (!(avgVol50 >= minVol)) {
    reasons.push(
      `Avg volume ${Math.round(avgVol50).toLocaleString()} < ${minVol.toLocaleString()} (thin)`
    );
  }

  if (price < sma200 && sma200 < sma200_1mo) {
    const isPullbackAbove50 = strategyId === "TREND_PULLBACK" && price >= sma50;
    if (!isPullbackAbove50) {
      reasons.push(`Below falling 200 SMA ($${price.toFixed(2)} < $${sma200.toFixed(2)})`);
    }
  }

  if (rsi > 80) {
    reasons.push(`RSI ${rsi.toFixed(1)} > 80 (overbought)`);
  }

  if (earningsDays !== null && earningsDays <= blackout) {
    reasons.push(`Earnings in ${earningsDays} days (blackout)`);
  }

  return {
    disqualified: reasons.length > 0,
    reasons,
  };
}

/* ── Base Score (0-55 deterministic) ───────────────────── */

export function computeBaseScore(
  bars: Bar[],
  spyBars: Bar[]
): BaseScoreResult {
  if (bars.length < 50) {
    return {
      maAlignmentScore: 0,
      relativeStrengthScore: 0,
      volumePatternScore: 0,
      trendQualityScore: 0,
      totalBaseScore: 0,
    };
  }

  const closes = bars.map((b) => b.c);
  const volumes = bars.map((b) => b.v);
  const price = closes[closes.length - 1];

  // 1. MA Alignment (0-20)
  const sma50 = bars.length >= 50 ? mean(closes.slice(-50)) : 0;
  const sma200 = bars.length >= 200 ? mean(closes.slice(-200)) : 0;
  let maScore = 0;
  if (sma200 > 0 && price > sma50 && price > sma200) {
    maScore = 20; // Above both
  } else if (sma200 > 0 && price > sma200) {
    maScore = 10; // Above 200 only
  } else if (sma50 > 0 && price > sma50) {
    maScore = 5; // Above 50 only
  }

  // 2. Relative Strength vs SPY (0-15)
  const spyCloses = spyBars.map((b) => b.c);
  const rs63 = computeRelativeStrength(closes, spyCloses);
  let rsScore = 0;
  if (rs63 >= 70) rsScore = 15;
  else if (rs63 >= 50) rsScore = 10;
  else if (rs63 >= 30) rsScore = 5;

  // 3. Volume Pattern (0-10)
  const recentVols = volumes.slice(-10);
  const avgVol50 = mean(volumes.slice(-50));
  let volScore = 0;
  if (avgVol50 > 0) {
    // Check for accumulation: above-avg volume on up days
    const upDayVols: number[] = [];
    const downDayVols: number[] = [];
    for (let i = bars.length - 10; i < bars.length; i++) {
      if (bars[i].c >= bars[i].o) upDayVols.push(bars[i].v);
      else downDayVols.push(bars[i].v);
    }
    const avgUpVol = upDayVols.length > 0 ? mean(upDayVols) : 0;
    const avgDownVol = downDayVols.length > 0 ? mean(downDayVols) : 0;

    if (avgUpVol > avgVol50 && avgUpVol > avgDownVol * 1.2) {
      volScore = 10; // Accumulation
    } else if (avgUpVol > avgDownVol) {
      volScore = 5; // Mild accumulation
    }
  }

  // 4. Trend Quality (0-10)
  let trendScore = 0;
  if (closes.length >= 50) {
    // Check for higher highs and higher lows over last 50 days
    const recentHighs: number[] = [];
    const recentLows: number[] = [];

    // Sample 5 swing points over 50 days
    for (let i = 0; i < 5; i++) {
      const segment = bars.slice(-(50 - i * 10), -(40 - i * 10) || undefined);
      if (segment.length > 0) {
        recentHighs.push(Math.max(...segment.map((b) => b.h)));
        recentLows.push(Math.min(...segment.map((b) => b.l)));
      }
    }

    // Count ascending highs and lows
    let ascendingHighs = 0;
    let ascendingLows = 0;
    for (let i = 1; i < recentHighs.length; i++) {
      if (recentHighs[i] >= recentHighs[i - 1]) ascendingHighs++;
      if (recentLows[i] >= recentLows[i - 1]) ascendingLows++;
    }

    if (ascendingHighs >= 3 && ascendingLows >= 3) {
      trendScore = 10; // Clean uptrend
    } else if (ascendingHighs >= 2 && ascendingLows >= 2) {
      trendScore = 5; // Mixed but mostly up
    }
  }

  return {
    maAlignmentScore: maScore,
    relativeStrengthScore: rsScore,
    volumePatternScore: volScore,
    trendQualityScore: trendScore,
    totalBaseScore: maScore + rsScore + volScore + trendScore,
  };
}

/* ── TradingView Consensus → Points (0-30) ─────────────── */

export function tvConsensusPoints(
  consensus: string | undefined
): number {
  switch (consensus?.toUpperCase()) {
    case "STRONG_BUY":
      return 30;
    case "BUY":
      return 22;
    case "NEUTRAL":
      return 10;
    case "SELL":
      return 3;
    case "STRONG_SELL":
      return 0;
    default:
      return 10; // Default to NEUTRAL if unknown
  }
}

/* ── Fundamental Quality → Points (0-15) ───────────────── */

export function fundamentalPoints(data: {
  epsGrowth?: number;
  revenueGrowth?: number;
} | undefined): number {
  if (!data) return 7; // Default mid-range if no data
  let pts = 0;
  if (data.epsGrowth !== undefined) {
    if (data.epsGrowth > 20) pts += 10;
    else if (data.epsGrowth > 0) pts += 7;
    else pts += 2;
  } else {
    pts += 5;
  }
  if (data.revenueGrowth !== undefined) {
    if (data.revenueGrowth > 10) pts += 5;
    else if (data.revenueGrowth > 0) pts += 3;
  } else {
    pts += 2;
  }
  return Math.min(15, pts);
}

/* ── Composite Score ───────────────────────────────────── */

export function computeCompositeScore(
  baseScore: number,
  tvPoints: number,
  fundPoints: number,
  multiScanBonus: boolean,
  setupType?: string,
  strategyId?: string,
): number {
  let score = baseScore + tvPoints + fundPoints;
  if (multiScanBonus) {
    score = Math.round(score * 1.1);
  }
  if (setupType && strategyId && setupMatchesStrategy(setupType, strategyId)) {
    score += 5;
  }
  return Math.min(100, Math.max(0, score));
}

/* ── Action Queue Classification ───────────────────────── */

export interface ActionQueueOverrides {
  actionableScoreGate?: number;
  settingUpScoreGate?: number;
  earlyStageScoreGate?: number;
}

export function classifyActionQueue(params: {
  score: number;
  distanceToPivotPct: number | null;
  volumeRatio: number;
  rsi: number;
  earningsDays: number | null;
  priceBelowSma50: boolean;
  failedBreakout: boolean;
  overrides?: ActionQueueOverrides;
  strategyId?: string;
  setupType?: string;
  priceBelowSma200?: boolean;
}): ActionQueue {
  const {
    score,
    distanceToPivotPct,
    volumeRatio,
    rsi,
    earningsDays,
    priceBelowSma50,
    failedBreakout,
    overrides,
    strategyId,
    setupType,
    priceBelowSma200,
  } = params;

  const actionableGate = overrides?.actionableScoreGate ?? 75;
  const settingUpGate = overrides?.settingUpScoreGate ?? 60;
  const earlyStageGate = overrides?.earlyStageScoreGate ?? 50;

  if (failedBreakout) {
    return "DAMAGED";
  }

  if (priceBelowSma50) {
    if (strategyId === "TREND_PULLBACK") {
      if (priceBelowSma200) return "DAMAGED";
    } else {
      return "DAMAGED";
    }
  }

  if (rsi > 70 || (distanceToPivotPct !== null && distanceToPivotPct < -10)) {
    return "EXTENDED";
  }

  const offStrategy =
    setupType && strategyId && !setupMatchesStrategy(setupType, strategyId);

  if (
    score >= actionableGate &&
    distanceToPivotPct !== null &&
    Math.abs(distanceToPivotPct) <= 5 &&
    volumeRatio >= 0.8 &&
    (earningsDays === null || earningsDays > 5)
  ) {
    return offStrategy ? "SETTING_UP" : "ACTIONABLE";
  }

  if (
    score >= settingUpGate &&
    distanceToPivotPct !== null &&
    distanceToPivotPct > -15 &&
    distanceToPivotPct <= -3
  ) {
    return "SETTING_UP";
  }

  if (score >= earlyStageGate) {
    return "EARLY_STAGE";
  }

  return "DAMAGED";
}

/* ── Pivot Detection (deterministic) ───────────────────── */

export interface PivotResult {
  pivotPrice: number;
  distanceToPivotPct: number; // negative = below pivot (typical pre-breakout)
  lookbackBars: number;
}

/**
 * Identify the consolidation pivot as the highest high over a recent
 * lookback window (excluding the most recent 2 bars to avoid noise).
 * Same bars → same pivot every time.
 */
export function detectPivot(bars: Bar[], lookback = 40): PivotResult | null {
  if (bars.length < 10) return null;

  const window = Math.min(lookback, bars.length - 2);
  if (window < 5) return null;

  const slice = bars.slice(-(window + 2), -2);
  const pivotPrice = Math.max(...slice.map((b) => b.h));
  if (!Number.isFinite(pivotPrice) || pivotPrice <= 0) return null;

  const price = bars[bars.length - 1].c;
  const distanceToPivotPct = ((price - pivotPrice) / pivotPrice) * 100;

  return {
    pivotPrice: Math.round(pivotPrice * 100) / 100,
    distanceToPivotPct: Math.round(distanceToPivotPct * 100) / 100,
    lookbackBars: window,
  };
}

/**
 * Same as detectPivot, but drops pivots that are absurdly far from price
 * (e.g. collapsed microcaps referencing a stale high).
 */
export function detectActionablePivot(
  bars: Bar[],
  lookback = 40
): PivotResult | null {
  const pivot = detectPivot(bars, lookback);
  if (!pivot) return null;
  if (Math.abs(pivot.distanceToPivotPct) > MAX_ABS_PIVOT_DISTANCE_PCT) {
    return null;
  }
  return pivot;
}

/* ── Deterministic Explanation ─────────────────────────── */

/**
 * Plain-English candidate explanation from computed fields only.
 * Used when agent enrichment is unavailable/timed out so Qualified
 * cards are never blank. Agent text should replace this when present.
 */
export function buildDeterministicExplanation(params: {
  symbol: string;
  sepaPassCount: number;
  baseScore: number;
  relativeStrength: number;
  volumeSignal: string;
  price: number;
  sma50: number;
  sma200: number;
  pivotPrice?: number | null;
  distanceToPivotPct?: number | null;
  disqualificationReasons?: string[];
}): string {
  const {
    symbol,
    sepaPassCount,
    baseScore,
    relativeStrength,
    volumeSignal,
    price,
    sma50,
    sma200,
    pivotPrice,
    distanceToPivotPct,
    disqualificationReasons = [],
  } = params;

  const maNote =
    price > sma50 && price > sma200
      ? "Price holds above the 50 and 200 SMAs"
      : price > sma200
        ? "Price is above the 200 SMA but mixed vs the 50"
        : "Trend vs major MAs is mixed";

  const pivotNote =
    pivotPrice != null && distanceToPivotPct != null
      ? distanceToPivotPct >= 0
        ? `trading at/above the $${pivotPrice.toFixed(2)} pivot (${distanceToPivotPct.toFixed(1)}%).`
        : `${Math.abs(distanceToPivotPct).toFixed(1)}% below the $${pivotPrice.toFixed(2)} pivot.`
      : "pivot level pending confirmation.";

  const volNote =
    volumeSignal === "ACCUMULATION"
      ? "Volume skews to accumulation."
      : volumeSignal === "DISTRIBUTION"
        ? "Volume skews to distribution — watch closely."
        : "Volume is neutral.";

  const invalidate =
    disqualificationReasons.length > 0
      ? ` Watch-outs: ${disqualificationReasons.join("; ")}.`
      : sma50 > 0
        ? ` Invalidation: a close below the 50 SMA ($${sma50.toFixed(2)}) would damage the structure.`
        : "";

  return (
    `${symbol} — base ${baseScore}/55, SEPA ${sepaPassCount}/8. ` +
    `${maNote}. Currently ${pivotNote} ` +
    `RS vs SPY is ${relativeStrength}. ${volNote}` +
    invalidate
  );
}

/* ── Deterministic Setup Type Detection ───────────────── */

function checkRangeContraction(bars: Bar[]): boolean {
  if (bars.length < 30) return false;
  const recent = bars.slice(-10);
  const prior = bars.slice(-30, -10);
  const rHi = Math.max(...recent.map((b) => b.h));
  const rLo = Math.min(...recent.map((b) => b.l));
  const pHi = Math.max(...prior.map((b) => b.h));
  const pLo = Math.min(...prior.map((b) => b.l));
  if (pLo <= 0 || rLo <= 0) return false;
  const recentPct = (rHi - rLo) / rLo;
  const priorPct = (pHi - pLo) / pLo;
  return recentPct < priorPct * 0.7;
}

export function detectSetupType(
  bars: Bar[],
  pivot: PivotResult | null,
  relativeStrength: number,
): string {
  if (bars.length < 50) return "NONE";

  const closes = bars.map((b) => b.c);
  const volumes = bars.map((b) => b.v);
  const highs = bars.map((b) => b.h);
  const price = closes[closes.length - 1];
  const sma21 = mean(closes.slice(-21));
  const sma50 = mean(closes.slice(-50));
  const sma200 = bars.length >= 200 ? mean(closes.slice(-200)) : 0;
  const high52w = Math.max(...highs.slice(-252));
  const avgVol50 = mean(volumes.slice(-50));
  const avgVol10 = mean(volumes.slice(-10));

  if (
    pivot &&
    pivot.distanceToPivotPct >= -2 &&
    avgVol10 > avgVol50 * 1.3
  ) {
    return "BREAKOUT";
  }

  const nearHigh = price >= high52w * 0.85;
  const volDryUp = avgVol10 < avgVol50 * 0.8;
  if (
    nearHigh &&
    volDryUp &&
    checkRangeContraction(bars) &&
    pivot &&
    pivot.distanceToPivotPct != null &&
    pivot.distanceToPivotPct < 0 &&
    pivot.distanceToPivotPct > -15
  ) {
    return "VCP";
  }

  const inUptrend = sma200 > 0 && sma50 > sma200 && price > sma200;
  const nearSma21 = Math.abs(price - sma21) / sma21 < 0.03;
  const nearSma50 = Math.abs(price - sma50) / sma50 < 0.03;
  if (inUptrend && (nearSma21 || nearSma50)) {
    return "PULLBACK";
  }

  if (relativeStrength >= 80 && price > sma50 && price >= high52w * 0.9) {
    return "RS_LEADER";
  }

  return "SEPA";
}

/* ── Volume Signal Classification ──────────────────────── */

export function classifyVolumeSignal(
  bars: Bar[]
): "ACCUMULATION" | "DISTRIBUTION" | "NEUTRAL" {
  if (bars.length < 50) return "NEUTRAL";

  const volumes = bars.map((b) => b.v);
  const avgVol50 = mean(volumes.slice(-50));
  const recent = bars.slice(-10);

  let upVolTotal = 0;
  let downVolTotal = 0;
  let upDays = 0;
  let downDays = 0;

  for (const bar of recent) {
    if (bar.c >= bar.o) {
      upVolTotal += bar.v;
      upDays++;
    } else {
      downVolTotal += bar.v;
      downDays++;
    }
  }

  const avgUpVol = upDays > 0 ? upVolTotal / upDays : 0;
  const avgDownVol = downDays > 0 ? downVolTotal / downDays : 0;

  if (avgUpVol > avgVol50 * 1.1 && avgUpVol > avgDownVol * 1.3) {
    return "ACCUMULATION";
  }
  if (avgDownVol > avgVol50 * 1.1 && avgDownVol > avgUpVol * 1.3) {
    return "DISTRIBUTION";
  }
  return "NEUTRAL";
}

/* ── Regime-Adaptive Thresholds ───────────────────────── */

export interface RegimeThresholds {
  minBaseScore: number;
  preferredSetupTypes: string[];
  maxNewCandidates: number;
  scanLabel: string;
}

export function regimeThresholds(regime: string): RegimeThresholds {
  switch (regime) {
    case "RISK_ON":
      return {
        minBaseScore: 20,
        preferredSetupTypes: ["VCP", "BREAKOUT", "RS_LEADER"],
        maxNewCandidates: 15,
        scanLabel: "Scanning for breakouts and VCP setups",
      };
    case "MODERATE":
      return {
        minBaseScore: 25,
        preferredSetupTypes: ["VCP", "PULLBACK", "BREAKOUT", "RS_LEADER"],
        maxNewCandidates: 10,
        scanLabel: "Scanning all setup types",
      };
    case "CAUTIOUS":
      return {
        minBaseScore: 35,
        preferredSetupTypes: ["PULLBACK", "RS_LEADER"],
        maxNewCandidates: 5,
        scanLabel: "Scanning for pullbacks and RS leaders only",
      };
    case "OFF":
      return {
        minBaseScore: 45,
        preferredSetupTypes: ["RS_LEADER"],
        maxNewCandidates: 3,
        scanLabel: "Minimal scanning — capital preservation mode",
      };
    default:
      return {
        minBaseScore: 25,
        preferredSetupTypes: ["VCP", "PULLBACK", "BREAKOUT", "RS_LEADER"],
        maxNewCandidates: 10,
        scanLabel: "Scanning all setup types",
      };
  }
}

export function strategyAwareThresholds(
  regime: string,
  strategyId?: string,
  thresholdProfile?: import("@/lib/threshold-profile").ThresholdProfile,
): RegimeThresholds {
  const base = regimeThresholds(regime);

  if (thresholdProfile) {
    const profileMinBase = thresholdProfile.regimeMinBaseScores[regime] ?? base.minBaseScore;
    const profileMaxCandidates = thresholdProfile.maxNewCandidates[regime] ?? base.maxNewCandidates;
    base.minBaseScore = profileMinBase;
    base.maxNewCandidates = profileMaxCandidates;
  }

  if (!strategyId) return base;

  if (isCustomStrategy(strategyId) && strategyId !== "CUSTOM") return base;

  const template = getTemplateById(strategyId);
  const strategySetups = template.preferredSetups as string[];

  const intersection = base.preferredSetupTypes.filter((s: string) =>
    strategySetups.includes(s),
  );
  const merged = intersection.length > 0 ? intersection : strategySetups;

  return {
    ...base,
    preferredSetupTypes: merged,
    scanLabel: `${template.name}: scanning for ${merged.join(", ").toLowerCase()} setups`,
  };
}

/* ── Full Pre-Filter Pipeline ──────────────────────────── */

export interface PreFilterOverrides {
  minSwingPrice?: number;
  minAvgVolume50?: number;
  earningsBlackoutDays?: number;
  sepaPassThreshold?: number;
  strategyId?: string;
}

export function runPreFilter(
  symbol: string,
  bars: Bar[],
  spyBars: Bar[],
  earningsDays: number | null,
  overrides?: PreFilterOverrides,
): PreFilterResult {
  const closes = bars.map((b) => b.c);
  const price = closes.length > 0 ? closes[closes.length - 1] : 0;
  const rsi = computeRSI(closes);

  const sepa = checkSepaTemplate(bars, overrides?.sepaPassThreshold, overrides?.strategyId);
  const disqualification = checkDisqualifications(bars, rsi, earningsDays, overrides, overrides?.strategyId);
  const baseScore = computeBaseScore(bars, spyBars);

  const sma50 = bars.length >= 50 ? mean(closes.slice(-50)) : 0;
  const sma150 = bars.length >= 150 ? mean(closes.slice(-150)) : 0;
  const sma200 = bars.length >= 200 ? mean(closes.slice(-200)) : 0;
  const high52w = bars.length >= 252 ? Math.max(...bars.slice(-252).map((b) => b.h)) : Math.max(...bars.map((b) => b.h));
  const low52w = bars.length >= 252 ? Math.min(...bars.slice(-252).map((b) => b.l)) : Math.min(...bars.map((b) => b.l));

  const spyCloses = spyBars.map((b) => b.c);
  const rs = computeRelativeStrength(closes, spyCloses);
  const volumes = bars.map((b) => b.v);
  const volRatio = volumes.length >= 50
    ? mean(volumes.slice(-5)) / mean(volumes.slice(-50))
    : 1;

  const passes = sepa.passes && !disqualification.disqualified;

  return {
    symbol,
    passes,
    sepa,
    disqualification,
    baseScore,
    rsi14: rsi,
    price,
    sma50,
    sma150,
    sma200,
    high52w,
    low52w,
    relativeStrength: rs,
    volumeRatio: volRatio,
  };
}
