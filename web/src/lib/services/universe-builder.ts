/**
 * Universe Builder — multi-source candidate universe for swing-trade scanning.
 *
 * Builds the candidate list from multiple broker data sources, deduplicates,
 * and returns a universe of 30-50 raw candidates for pre-filtering.
 *
 * Sources (fetched in parallel):
 *   1. Broker market movers (top gainers with momentum)
 *   2. Broker most active by volume (institutional interest)
 *   3. Fallback watchlist of liquid stocks (weekends/holidays)
 *
 * The universe builder does NOT score or filter — that's the scoring engine's
 * job. It purely assembles the raw candidate pool.
 *
 * Refs: feature-discovery.md §3.1, DEC-04 (trading universe)
 */

import { getBroker } from "@/lib/broker";
import type { MarketMover, MostActiveStock } from "@/lib/broker/types";

/* ── Types ──────────────────────────────────────────────── */

export interface UniverseStock {
  symbol: string;
  source: string;
  sources: string[]; // all sources that flagged this stock
  price?: number;
  changePct?: number;
  volume?: number;
}

export interface UniverseBuildResult {
  stocks: UniverseStock[];
  meta: {
    moversCount: number;
    activeCount: number;
    fallbackCount: number;
    totalRaw: number;
    totalDeduped: number;
    buildTimeMs: number;
    errors: string[];
  };
}

/* ── Universe filters (DEC-04) ─────────────────────────── */

const UNIVERSE_PRICE_MIN = 5; // Minimum $5 (filter penny stocks from movers)
const UNIVERSE_PRICE_MAX = 10000; // No BRK.A-class outliers
const MAX_UNIVERSE_SIZE = 50; // Cap before pre-filtering

/* ── Fallback universe for sparse broker data ──────────── */

const FALLBACK_UNIVERSE = [
  // Mega-cap tech (liquid, often in setups)
  "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "AMD",
  "AVGO", "CRM", "NFLX", "ADBE", "ORCL", "ASML",
  // Large-cap non-tech (sector diversity)
  "LLY", "UNH", "JPM", "V", "MA", "HD", "PG", "COST",
  "ABBV", "MRK",
] as const;

/* ── Builder ───────────────────────────────────────────── */

export async function buildCandidateUniverse(): Promise<UniverseBuildResult> {
  const start = Date.now();
  const broker = getBroker();
  const seen = new Map<string, UniverseStock>();
  const errors: string[] = [];
  let moversCount = 0;
  let activeCount = 0;
  let fallbackCount = 0;

  function addStock(symbol: string, source: string, data?: Partial<UniverseStock>) {
    const existing = seen.get(symbol);
    if (existing) {
      if (!existing.sources.includes(source)) {
        existing.sources.push(source);
      }
      // Update price if we didn't have it
      if (!existing.price && data?.price) existing.price = data.price;
      if (existing.changePct === undefined && data?.changePct !== undefined) {
        existing.changePct = data.changePct;
      }
      return;
    }
    seen.set(symbol, {
      symbol,
      source,
      sources: [source],
      price: data?.price,
      changePct: data?.changePct,
      volume: data?.volume,
    });
  }

  // Fetch all sources in parallel
  const [moversResult, activeResult] = await Promise.allSettled([
    broker.getMarketMovers?.("stocks") as Promise<{
      gainers: MarketMover[];
      losers: MarketMover[];
    }>,
    broker.getMostActiveStocks?.("volume", 25) as Promise<MostActiveStock[]>,
  ]);

  // Source 1: Market movers — gainers with meaningful momentum
  if (moversResult.status === "fulfilled" && moversResult.value) {
    const { gainers = [], losers = [] } = moversResult.value;

    for (const g of gainers) {
      if (
        g.price >= UNIVERSE_PRICE_MIN &&
        g.price <= UNIVERSE_PRICE_MAX &&
        g.percent_change > 0.5 // At least 0.5% gain — shows momentum
      ) {
        addStock(g.symbol, "gainer", {
          price: g.price,
          changePct: g.percent_change,
          volume: g.volume,
        });
        moversCount++;
      }
    }

    // Include top 5 oversold losers (> 3% drop) — potential bounce candidates
    for (const l of losers.slice(0, 5)) {
      if (
        l.price >= UNIVERSE_PRICE_MIN &&
        l.price <= UNIVERSE_PRICE_MAX &&
        l.percent_change < -3
      ) {
        addStock(l.symbol, "oversold", {
          price: l.price,
          changePct: l.percent_change,
          volume: l.volume,
        });
        moversCount++;
      }
    }
  } else if (moversResult.status === "rejected") {
    errors.push(`Market movers: ${moversResult.reason}`);
  }

  // Source 2: Most active by volume — institutional interest signals
  if (activeResult.status === "fulfilled" && activeResult.value) {
    for (const a of activeResult.value) {
      addStock(a.symbol, "most_active", { volume: a.volume });
      activeCount++;
    }
  } else if (activeResult.status === "rejected") {
    errors.push(`Most active: ${activeResult.reason}`);
  }

  // Source 3: Fallback — supplement if broker returned sparse data
  if (seen.size < 15) {
    console.log(
      `[universe-builder] Only ${seen.size} candidates from broker, adding fallback stocks`
    );
    for (const sym of FALLBACK_UNIVERSE) {
      if (seen.size >= MAX_UNIVERSE_SIZE) break;
      if (!seen.has(sym)) {
        addStock(sym, "fallback");
        fallbackCount++;
      }
    }
  }

  const stocks = Array.from(seen.values()).slice(0, MAX_UNIVERSE_SIZE);

  return {
    stocks,
    meta: {
      moversCount,
      activeCount,
      fallbackCount,
      totalRaw: moversCount + activeCount + fallbackCount,
      totalDeduped: stocks.length,
      buildTimeMs: Date.now() - start,
      errors,
    },
  };
}

/**
 * Get the SPY symbol for relative strength calculations.
 * SPY bars are fetched once and reused across all candidate evaluations.
 */
export const SPY_SYMBOL = "SPY";
