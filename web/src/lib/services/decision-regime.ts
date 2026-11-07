/**
 * One regime snapshot for Discover, risk, proposals, and analysis.
 * Computed from broker tape and stored on the decision row.
 * The agent may comment on it. The agent does not choose the label.
 */

import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";
import {
  REGIME_MAX_AGE_MS,
  classifyTape,
  type DecisionRegime,
} from "@/lib/trading/decision-rules";
import {
  clearRegimeSnapshot,
  getControls,
  markFreshness,
  saveRegimeSnapshot,
} from "@/lib/services/trading-controls";

export interface RegimeAssessment {
  regime: DecisionRegime;
  spyChange: number;
  qqqChange: number;
  vix: number;
  breadthAbove200: number;
  breadthAbove50: number;
  sectorLeaders: string[];
  sectorLaggards: string[];
  reasoning: string;
  scanGuidance: string;
  timestamp: string;
  source: "broker";
}

function guidance(regime: DecisionRegime): string {
  if (regime === "RISK_ON") return "Favor VCP/breakout setups; standard thresholds.";
  if (regime === "CAUTIOUS" || regime === "OFF") {
    return "Raise score bar; prefer tight risk and fewer new entries.";
  }
  return "Evaluate all setup types with standard score thresholds.";
}

export async function buildBrokerRegime(): Promise<RegimeAssessment> {
  const broker = getBroker();
  const quotes = await broker.getQuotes(["SPY", "QQQ"]);
  await markFreshness("quotes").catch(() => undefined);
  const spyQ = quotes.find((q) => q.symbol === "SPY");
  const qqqQ = quotes.find((q) => q.symbol === "QQQ");
  const spyChange = spyQ?.changePct ?? 0;
  const qqqChange = qqqQ?.changePct ?? 0;

  let vix = 20;
  let breadthAbove200 = 50;
  let breadthAbove50 = 50;
  let price: number | null = null;
  let sma50: number | null = null;
  let sma200: number | null = null;

  if (broker.getHistoricalBars) {
    const start = new Date();
    start.setMonth(start.getMonth() - 14);
    const spyBars: Bar[] = await broker.getHistoricalBars("SPY", {
      timeframe: "1D",
      limit: 252,
      start: start.toISOString().split("T")[0],
    });
    if (spyBars.length >= 50) {
      const closes = spyBars.map((b) => b.c);
      sma50 = closes.slice(-50).reduce((s, v) => s + v, 0) / 50;
      sma200 = closes.length >= 200
        ? closes.slice(-200).reduce((s, v) => s + v, 0) / 200
        : sma50;
      price = closes[closes.length - 1];
      breadthAbove200 = price > sma200 ? 62 : 38;
      breadthAbove50 = price > sma50 ? 58 : 42;
      const rets: number[] = [];
      for (let i = closes.length - 20; i < closes.length; i++) {
        if (i > 0 && closes[i - 1] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
      }
      if (rets.length > 5) {
        const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
        const variance = rets.reduce((s, v) => s + (v - mean) ** 2, 0) / rets.length;
        vix = Math.round(Math.sqrt(variance) * Math.sqrt(252) * 100 * 10) / 10;
        vix = Math.min(80, Math.max(8, vix));
      }
    }
  }

  const regime = classifyTape({ price, sma50, sma200, vix, spyChange });
  const reasoning = price == null || sma50 == null || sma200 == null
    ? "SPY trend bars were incomplete. Regime stays moderate until the tape is complete."
    : `SPY ${spyChange >= 0 ? "+" : ""}${spyChange.toFixed(2)}%, ` +
      `QQQ ${qqqChange >= 0 ? "+" : ""}${qqqChange.toFixed(2)}%. ` +
      `SPY is ${price > sma200 ? "above" : "below"} its 200 SMA and ` +
      `${price > sma50 ? "above" : "below"} its 50 SMA. ` +
      `Implied stress proxy (20d realized vol) ≈ ${vix.toFixed(1)}.`;

  return {
    regime,
    spyChange,
    qqqChange,
    vix,
    breadthAbove200,
    breadthAbove50,
    sectorLeaders: [],
    sectorLaggards: [],
    reasoning,
    scanGuidance: guidance(regime),
    timestamp: new Date().toISOString(),
    source: "broker",
  };
}

function payloadIsAssessment(value: unknown): value is RegimeAssessment {
  if (!value || typeof value !== "object") return false;
  const regime = (value as RegimeAssessment).regime;
  return regime === "RISK_ON" || regime === "MODERATE" || regime === "CAUTIOUS" || regime === "OFF";
}

export async function getDecisionRegime(): Promise<RegimeAssessment> {
  const row = await getControls();
  if (
    payloadIsAssessment(row.regimePayload) &&
    row.regimeAsOf &&
    Date.now() - row.regimeAsOf.getTime() <= REGIME_MAX_AGE_MS
  ) {
    return row.regimePayload;
  }
  const fresh = await buildBrokerRegime();
  await saveRegimeSnapshot({
    regime: fresh.regime,
    asOf: new Date(fresh.timestamp),
    payload: fresh,
  });
  return fresh;
}

export async function invalidateDecisionRegime(): Promise<void> {
  await clearRegimeSnapshot();
}
