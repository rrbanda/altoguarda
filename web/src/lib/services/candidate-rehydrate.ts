/**
 * Rehydrate Discover candidates with deterministic SEPA / pivot / explanation
 * fields from live bars. Used to repair incomplete pipeline rows (e.g. older
 * scan_results backfills) without waiting on the agent.
 *
 * Refs: feature-discovery.md §2.1 (deterministic layer)
 */

import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";
import {
  runPreFilter,
  classifyVolumeSignal,
  detectPivot,
  detectActionablePivot,
  buildDeterministicExplanation,
  classifyActionQueue,
  MAX_ABS_PIVOT_DISTANCE_PCT,
  type ActionQueue,
  type PreFilterResult,
  type PivotResult,
} from "./scoring-engine";
import { SPY_SYMBOL } from "./universe-builder";
import {
  getActiveCandidates,
  addCandidate,
  invalidateBrokenCandidates,
} from "./candidate-service";
import { getTradingPlan } from "@/lib/services/trading-plan-service";

export interface RehydrateResult {
  updated: number;
  invalidated: number;
  failed: string[];
  skipped: string[];
}

export interface ClassifiedCandidate {
  candidate: Awaited<ReturnType<typeof getActiveCandidates>>[number];
  preFilter: PreFilterResult;
  actionQueue: ActionQueue;
  pivot: PivotResult | null;
}

export async function rehydrateActiveCandidates(): Promise<RehydrateResult> {
  const broker = getBroker();
  const [active, plan] = await Promise.all([
    getActiveCandidates(),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;
  const failed: string[] = [];
  const skipped: string[] = [];
  const toInvalidate: string[] = [];
  let updated = 0;

  if (active.length === 0) {
    return { updated: 0, invalidated: 0, failed, skipped };
  }

  const barsStart = new Date();
  barsStart.setMonth(barsStart.getMonth() - 18);
  const barsStartStr = barsStart.toISOString().split("T")[0];

  let spyBars: Bar[] = [];
  try {
    if (broker.getHistoricalBars) {
      spyBars = await broker.getHistoricalBars(SPY_SYMBOL, {
        timeframe: "1D",
        limit: 252,
        start: barsStartStr,
      });
    }
  } catch (err) {
    console.warn("[rehydrate] SPY bars failed:", err);
  }

  const BATCH = 5;
  for (let i = 0; i < active.length; i += BATCH) {
    const batch = active.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (c) => {
        try {
          if (!broker.getHistoricalBars) {
            skipped.push(c.symbol);
            return;
          }
          const bars = await broker.getHistoricalBars(c.symbol, {
            timeframe: "1D",
            limit: 252,
            start: barsStartStr,
          });
          if (bars.length < 50) {
            skipped.push(c.symbol);
            return;
          }

          const pf = runPreFilter(c.symbol, bars, spyBars, c.earningsDays, { strategyId });
          if (!pf.passes) {
            toInvalidate.push(c.symbol);
            return;
          }

          const rawPivot = detectPivot(bars);
          if (
            rawPivot &&
            Math.abs(rawPivot.distanceToPivotPct) > MAX_ABS_PIVOT_DISTANCE_PCT
          ) {
            // Keep row but force clear of non-actionable structure via null pivot below
            console.info(
              `[rehydrate] ${c.symbol}: clearing absurd pivot (${rawPivot.distanceToPivotPct.toFixed(1)}%)`
            );
          }
          const pivot = detectActionablePivot(bars);
          const volumeSignal = classifyVolumeSignal(bars);
          const explanation = buildDeterministicExplanation({
            symbol: c.symbol,
            sepaPassCount: pf.sepa.passCount,
            baseScore: pf.baseScore.totalBaseScore,
            relativeStrength: pf.relativeStrength,
            volumeSignal,
            price: pf.price,
            sma50: pf.sma50,
            sma200: pf.sma200,
            pivotPrice: pivot?.pivotPrice,
            distanceToPivotPct: pivot?.distanceToPivotPct,
            disqualificationReasons: pf.disqualification.reasons,
          });

          // Prefer fresh deterministic structure text so SMA/pivot match bars;
          // keep longer agent prose only when it already cites matching SMA50.
          const smaToken =
            pf.sma50 > 0 ? `$${pf.sma50.toFixed(2)}` : null;
          const keepAgentText = Boolean(
            c.explanation &&
              c.explanation.length > 80 &&
              (!smaToken || c.explanation.includes(smaToken))
          );

          await addCandidate({
            symbol: c.symbol,
            companyName: c.companyName ?? undefined,
            // Don't keep stale inflated agent scores when base collapsed
            score: Math.max(pf.baseScore.totalBaseScore, keepAgentText ? c.score : 0),
            baseScore: pf.baseScore.totalBaseScore,
            sepaPassCount: pf.sepa.passCount,
            sepaDetails: JSON.stringify(pf.sepa.criteria),
            setupType:
              c.setupType && c.setupType !== "NONE" && c.setupType !== "SEPA"
                ? c.setupType
                : "SEPA",
            currentPrice: pf.price,
            pivotPrice: pivot?.pivotPrice,
            distanceToPivotPct: pivot?.distanceToPivotPct,
            volumeSignal,
            relativeStrength: pf.relativeStrength,
            explanation: keepAgentText ? c.explanation! : explanation,
            setupReasoning: c.setupReasoning ?? undefined,
            sector: c.sector ?? undefined,
            earningsDays: c.earningsDays ?? undefined,
            riskNote: c.riskNote ?? undefined,
            sources: c.sources ?? undefined,
            lastScanId: c.lastScanId ?? undefined,
          });
          updated++;
        } catch (err) {
          console.error(`[rehydrate] ${c.symbol} failed:`, err);
          failed.push(c.symbol);
        }
      })
    );
  }

  let invalidated = 0;
  if (toInvalidate.length > 0) {
    const rows = await invalidateBrokenCandidates(
      toInvalidate,
      "SEPA template broken on rehydrate"
    );
    invalidated = rows.length;
  }

  return { updated, invalidated, failed, skipped };
}

/**
 * Fetch bars, run pre-filter, and classify action queue for all active
 * candidates. Returns per-candidate classification so callers can decide
 * promotions/demotions deterministically.
 */
export async function rehydrateAndClassify(): Promise<ClassifiedCandidate[]> {
  const broker = getBroker();
  const [active, plan] = await Promise.all([
    getActiveCandidates(),
    getTradingPlan().catch(() => null),
  ]);
  const strategyId = plan?.strategy;
  if (active.length === 0) return [];

  const barsStart = new Date();
  barsStart.setMonth(barsStart.getMonth() - 18);
  const barsStartStr = barsStart.toISOString().split("T")[0];

  let spyBars: import("@/lib/broker/types").Bar[] = [];
  try {
    if (broker.getHistoricalBars) {
      spyBars = await broker.getHistoricalBars(SPY_SYMBOL, {
        timeframe: "1D",
        limit: 252,
        start: barsStartStr,
      });
    }
  } catch (err) {
    console.warn("[rehydrate-classify] SPY bars failed:", err);
  }

  const results: ClassifiedCandidate[] = [];
  const toInvalidate: string[] = [];

  const BATCH = 5;
  for (let i = 0; i < active.length; i += BATCH) {
    const batch = active.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (c) => {
        try {
          if (!broker.getHistoricalBars) return;
          const bars = await broker.getHistoricalBars(c.symbol, {
            timeframe: "1D",
            limit: 252,
            start: barsStartStr,
          });
          if (bars.length < 50) return;

          const pf = runPreFilter(c.symbol, bars, spyBars, c.earningsDays, { strategyId });
          if (!pf.passes) {
            toInvalidate.push(c.symbol);
            return;
          }

          const pivot = detectActionablePivot(bars);
          const closes = bars.map((b) => b.c);
          const sma200 = closes.length >= 200
            ? closes.slice(-200).reduce((s, v) => s + v, 0) / 200
            : 0;

          const actionQueue = classifyActionQueue({
            score: Math.max(pf.baseScore.totalBaseScore, c.score),
            distanceToPivotPct: pivot?.distanceToPivotPct ?? null,
            volumeRatio: pf.volumeRatio,
            rsi: pf.rsi14,
            earningsDays: c.earningsDays,
            priceBelowSma50: pf.price < pf.sma50,
            failedBreakout: false,
            strategyId,
            setupType: c.setupType ?? undefined,
            priceBelowSma200: sma200 > 0 && pf.price < sma200,
          });

          results.push({ candidate: c, preFilter: pf, actionQueue, pivot });
        } catch (err) {
          console.error(`[rehydrate-classify] ${c.symbol} failed:`, err);
        }
      })
    );
  }

  if (toInvalidate.length > 0) {
    await invalidateBrokenCandidates(
      toInvalidate,
      "SEPA template broken on classify"
    );
  }

  return results;
}
