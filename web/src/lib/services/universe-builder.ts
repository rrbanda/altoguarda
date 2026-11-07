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
import type { BrokerAdapter, MarketMover, MostActiveStock } from "@/lib/broker/types";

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
  // Mega-cap tech
  "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "AMD",
  "AVGO", "CRM", "NFLX", "ADBE", "ORCL", "ASML",
  // Healthcare / Biotech
  "LLY", "UNH", "ABBV", "MRK", "ISRG", "REGN",
  // Financials
  "JPM", "V", "MA", "GS", "AXP",
  // Consumer / Retail
  "HD", "COST", "PG", "SBUX", "NKE",
  // Industrials / Energy
  "GE", "CAT", "DE", "XOM", "SLB",
  // Growth mid-cap (frequently form SEPA setups)
  "CELH", "DUOL", "AXON", "CRWD", "PANW", "MELI", "DKNG",
  "DASH", "TTD", "COIN",
] as const;

// Cache last successful broker-sourced universe (survives off-hours)
const cachedUniverse: { symbols: string[]; timestamp: number } = {
  symbols: [],
  timestamp: 0,
};
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours

/* ── ETF / Non-Common-Stock Filter ─────────────────────── */

const EXCLUDED_NAME_PATTERNS = [
  /\bETF\b/i,
  /\bFund\b/i,
  /\bTrust\b/i,
  /\bProShares\b/i,
  /\bDirexion\b/i,
  /\biShares\b/i,
  /\bSPDR\b/i,
  /\bVanguard\b/i,
  /\bInvesco\b/i,
  /\b[23][Xx]\b/,
  /\bBull\b/i,
  /\bBear\b/i,
  /\bLeveraged\b/i,
  /\bInverse\b/i,
  /\bUltra\b/i,
];

export async function filterExcludedAssets(
  symbols: string[],
  broker: BrokerAdapter,
): Promise<Set<string>> {
  const excluded = new Set<string>();
  const checks = symbols.map(async (symbol) => {
    try {
      const info = await broker.getInstrument(symbol);
      if (info.name && EXCLUDED_NAME_PATTERNS.some((p) => p.test(info.name!))) {
        excluded.add(symbol);
      }
    } catch {
      // If we can't fetch asset info, keep the symbol (fail open for scans)
    }
  });
  await Promise.all(checks);
  return excluded;
}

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

  // Cache broker-sourced symbols for off-hours reuse
  const brokerSourcedCount = seen.size;
  if (brokerSourcedCount >= 10) {
    cachedUniverse.symbols = Array.from(seen.keys());
    cachedUniverse.timestamp = Date.now();
    console.log(`[universe-builder] Cached ${cachedUniverse.symbols.length} broker-sourced symbols`);
  }

  // Source 3: Fallback — supplement if broker returned sparse data
  if (seen.size < 15) {
    // Try cached universe from last successful broker fetch first
    const cacheAge = Date.now() - cachedUniverse.timestamp;
    if (cachedUniverse.symbols.length > 0 && cacheAge < CACHE_TTL_MS) {
      console.log(
        `[universe-builder] Only ${seen.size} from broker, adding ${cachedUniverse.symbols.length} cached symbols (${Math.round(cacheAge / 60000)}min old)`
      );
      for (const sym of cachedUniverse.symbols) {
        if (seen.size >= MAX_UNIVERSE_SIZE) break;
        if (!seen.has(sym)) {
          addStock(sym, "cached");
          fallbackCount++;
        }
      }
    }

    // Still sparse? Add static fallback
    if (seen.size < 15) {
      console.log(
        `[universe-builder] Only ${seen.size} candidates after cache, adding fallback stocks`
      );
      for (const sym of FALLBACK_UNIVERSE) {
        if (seen.size >= MAX_UNIVERSE_SIZE) break;
        if (!seen.has(sym)) {
          addStock(sym, "fallback");
          fallbackCount++;
        }
      }
    }
  }

  // Filter out ETFs, leveraged products, and non-common-stock instruments
  const allSymbols = Array.from(seen.keys());
  const excluded = await filterExcludedAssets(allSymbols, broker);
  if (excluded.size > 0) {
    for (const sym of excluded) {
      seen.delete(sym);
    }
    console.log(
      `[universe-builder] Excluded ${excluded.size} non-stock instruments: ${[...excluded].join(", ")}`
    );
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
