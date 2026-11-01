/**
 * Regime Classifier
 *
 * Classifies market regime from SPY trend and VIX level.
 * Without agent, uses simplified heuristic from quotes.
 * Caches in Redis for 5 minutes.
 *
 * See: docs/01-trading/strategy-spec.md
 */

import { redis } from "@/lib/redis";
import { getBroker } from "@/lib/broker";

export type Regime = "AGGRESSIVE" | "NORMAL" | "CAUTIOUS" | "DEFENSIVE";

export interface RegimeData {
  regime: Regime;
  spyChange: number;
  vixLevel: number;
  updatedAt: string;
  confidence: "HIGH" | "MEDIUM" | "LOW";
}

const CACHE_KEY = "regime:current";
const CACHE_TTL = parseInt(process.env.REGIME_CACHE_TTL_S ?? "300", 10);

/** Get current regime — cached */
export async function getCurrentRegime(): Promise<RegimeData> {
  // Check cache
  try {
    const cached = await redis.get(CACHE_KEY);
    if (cached) return JSON.parse(cached) as RegimeData;
  } catch {
    // Cache miss
  }

  // Compute fresh
  const regime = await computeRegime();

  // Cache result
  try {
    await redis.set(CACHE_KEY, JSON.stringify(regime), "EX", CACHE_TTL);
  } catch {
    // Non-fatal
  }

  return regime;
}

/** Compute regime from market data */
async function computeRegime(): Promise<RegimeData> {
  try {
    const broker = getBroker();
    const quotes = await broker.getQuotes(["SPY", "VIX"]);

    const spy = quotes.find((q) => q.symbol === "SPY");
    const vix = quotes.find((q) => q.symbol === "VIX");

    const spyChange = spy?.changePct ?? 0;
    const vixLevel = vix?.last ?? 20;

    const regime = classifyRegime(spyChange, vixLevel);

    return {
      regime,
      spyChange,
      vixLevel,
      updatedAt: new Date().toISOString(),
      confidence: spy && vix ? "HIGH" : "LOW",
    };
  } catch {
    // Fallback if broker unavailable
    return {
      regime: "CAUTIOUS",
      spyChange: 0,
      vixLevel: 0,
      updatedAt: new Date().toISOString(),
      confidence: "LOW",
    };
  }
}

/** Simple regime classification heuristic */
function classifyRegime(spyChangePct: number, vixLevel: number): Regime {
  // VIX-based thresholds
  if (vixLevel > 30) return "DEFENSIVE";
  if (vixLevel > 25) return "CAUTIOUS";

  // SPY trend
  if (spyChangePct > 0.5) return "AGGRESSIVE";
  if (spyChangePct < -1.0) return "CAUTIOUS";
  if (spyChangePct < -2.0) return "DEFENSIVE";

  return "NORMAL";
}

/** Invalidate regime cache (e.g., after a major event) */
export async function invalidateRegimeCache(): Promise<void> {
  await redis.del(CACHE_KEY);
}
