/**
 * Discover chart/data sync helpers (AR-F02 detail panel).
 * Same bars → SMA overlays; live quote/last close → header price; plan freshness checks.
 */

export interface CandlePoint {
  time: string;
  close: number;
}

export interface OverlayPoint {
  time: string;
  value: number;
}

/** Simple moving average series aligned to candle times (starts once period bars exist). */
export function computeSmaSeries(
  candles: CandlePoint[],
  period: number
): OverlayPoint[] {
  if (period < 1 || candles.length < period) return [];
  const out: OverlayPoint[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      out.push({
        time: candles[i].time,
        value: Math.round((sum / period) * 100) / 100,
      });
    }
  }
  return out;
}

export function lastSmaValue(series: OverlayPoint[]): number | null {
  if (series.length === 0) return null;
  return series[series.length - 1].value;
}

export type PriceSource = "live" | "last_close" | "scan";

export function resolveDisplayPrice(params: {
  quoteLast?: number | null;
  lastClose?: number | null;
  scanPrice?: number | null;
}): { price: number | null; source: PriceSource | null } {
  const { quoteLast, lastClose, scanPrice } = params;
  if (quoteLast != null && Number.isFinite(quoteLast) && quoteLast > 0) {
    return { price: quoteLast, source: "live" };
  }
  if (lastClose != null && Number.isFinite(lastClose) && lastClose > 0) {
    return { price: lastClose, source: "last_close" };
  }
  if (scanPrice != null && Number.isFinite(scanPrice) && scanPrice > 0) {
    return { price: scanPrice, source: "scan" };
  }
  return { price: null, source: null };
}

export type PlanFreshness =
  | { status: "ok" }
  | { status: "through_pivot"; message: string }
  | { status: "above_entry"; message: string }
  | { status: "below_stop"; message: string };

/**
 * Detect when saved plan levels no longer match the live tape.
 * Entry uses the first numeric in the entry field (handles "$a-$b" zones).
 */
export function assessPlanFreshness(params: {
  price: number | null;
  entry: number | null;
  stop: number | null;
  pivot: number | null;
}): PlanFreshness {
  const { price, entry, stop, pivot } = params;
  if (price == null || !Number.isFinite(price)) return { status: "ok" };

  if (stop != null && price < stop) {
    return {
      status: "below_stop",
      message: `Live price $${price.toFixed(2)} is below stop $${stop.toFixed(2)} — plan invalidated until revised.`,
    };
  }

  if (
    pivot != null &&
    entry != null &&
    price >= pivot &&
    entry <= pivot * 1.015
  ) {
    return {
      status: "through_pivot",
      message: `Already through pivot $${pivot.toFixed(2)} (live $${price.toFixed(2)}). Entry still set at breakout — refresh the plan.`,
    };
  }

  if (entry != null && price > entry * 1.02) {
    return {
      status: "above_entry",
      message: `Live price $${price.toFixed(2)} is above plan entry $${entry.toFixed(2)}. Refresh entry/stop/target.`,
    };
  }

  return { status: "ok" };
}

export function distanceToPivotPct(
  price: number | null,
  pivot: number | null
): number | null {
  if (price == null || pivot == null || pivot <= 0) return null;
  return Math.round(((price - pivot) / pivot) * 1000) / 10;
}

/** True when candidate has no persisted entry/stop/target to show. */
export function needsAutoDraftPlan(params: {
  planEntry?: string | null;
  planStop?: string | null;
  planTarget?: string | null;
}): boolean {
  const e = params.planEntry?.trim();
  const s = params.planStop?.trim();
  const t = params.planTarget?.trim();
  return !e || !s || !t;
}

const PRICE_SOURCE_RANK: Record<PriceSource, number> = {
  scan: 0,
  last_close: 1,
  live: 2,
};

/** Whether an open detail panel should (re)fill an unsaved auto-draft. */
export function shouldRefreshAutoDraft(params: {
  needsDraft: boolean;
  price: number | null;
  priceSource: PriceSource | null;
  candidateId: string;
  lastDraft: { candidateId: string; source: PriceSource } | null;
  userEdited: boolean;
}): boolean {
  if (!params.needsDraft || params.userEdited) return false;
  if (params.price == null || params.price <= 0 || !params.priceSource) return false;
  if (!params.lastDraft || params.lastDraft.candidateId !== params.candidateId) {
    return true;
  }
  return (
    PRICE_SOURCE_RANK[params.priceSource] >
    PRICE_SOURCE_RANK[params.lastDraft.source]
  );
}

/** Client-safe geometry matching server `buildDeterministicTradePlan`. */
export function suggestPlanFromLive(params: {
  currentPrice: number;
  pivotPrice?: number | null;
}): { entry: string; stop: string; target: string; rewardRisk: number } {
  const price = params.currentPrice;
  const pivot =
    params.pivotPrice && params.pivotPrice > 0 ? params.pivotPrice : price * 1.02;
  const brokenOut = price >= pivot * 0.995;
  const entryMid = brokenOut ? price : pivot;
  const entryLo = entryMid * (brokenOut ? 0.997 : 0.995);
  const entryHi = entryMid * (brokenOut ? 1.005 : 1.01);
  const structuralStop = pivot * 0.92;
  const pctStop = entryMid * 0.92;
  const stop = brokenOut
    ? Math.min(pctStop, structuralStop)
    : Math.min(price, pctStop);
  const risk = Math.max(entryMid - stop, entryMid * 0.01);
  const target = entryMid + risk * 2.5;
  const rewardRisk = risk > 0 ? (target - entryMid) / risk : 2.5;
  return {
    entry: `$${entryLo.toFixed(2)}-$${entryHi.toFixed(2)}`,
    stop: `$${stop.toFixed(2)}`,
    target: `$${target.toFixed(2)}`,
    rewardRisk: Math.round(rewardRisk * 100) / 100,
  };
}
