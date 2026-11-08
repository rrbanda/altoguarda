/**
 * Universe Builder — plan-scoped candidate universe for swing-trade scanning.
 *
 * When the user's trading plan has symbols, those symbols ARE the universe.
 * When the plan is empty (new user / no symbols selected), falls back to the
 * active strategy template's suggestedSymbols, or broker movers for CUSTOM.
 *
 * The universe builder does NOT score or filter — that's the scoring engine's
 * job. It purely assembles the raw candidate pool.
 *
 * Refs: feature-discovery.md §3.1, DEC-04 (trading universe)
 */

import { getBroker } from "@/lib/broker";
import type { BrokerAdapter, MarketMover, MostActiveStock } from "@/lib/broker/types";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { getTemplateById } from "@/lib/strategy-templates";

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

// Cache last successful broker-sourced universe (for empty-plan bootstrap)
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

export async function buildCandidateUniverse(
  brokerOverride?: BrokerAdapter,
  planOverride?: { symbols: string[]; strategy: string },
): Promise<UniverseBuildResult> {
  const start = Date.now();
  const broker = brokerOverride ?? getBroker();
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

  const plan = planOverride ?? await getTradingPlan()
    .then((p) => ({ symbols: p.symbols, strategy: p.strategy }))
    .catch(() => ({ symbols: [] as string[], strategy: "MOMENTUM_BREAKOUT" }));

  const planSymbols = plan.symbols;

  // Plan-scoped mode: when the user has selected symbols, those ARE the universe
  if (planSymbols.length > 0) {
    for (const sym of planSymbols) {
      addStock(sym, "trading_plan");
    }
    console.log(
      `[universe-builder] Plan-scoped: ${planSymbols.length} symbols from trading plan`
    );

    const stocks = Array.from(seen.values()).slice(0, MAX_UNIVERSE_SIZE);
    return {
      stocks,
      meta: {
        moversCount: 0,
        activeCount: 0,
        fallbackCount: 0,
        totalRaw: planSymbols.length,
        totalDeduped: stocks.length,
        buildTimeMs: Date.now() - start,
        errors,
      },
    };
  }

  // Empty plan — bootstrap from strategy template's suggestedSymbols
  const template = getTemplateById(plan.strategy);
  if (template.suggestedSymbols.length > 0) {
    for (const sym of template.suggestedSymbols) {
      addStock(sym, "template");
      fallbackCount++;
    }
    console.log(
      `[universe-builder] No plan symbols, using ${template.suggestedSymbols.length} from ${template.id} template`
    );
  }

  // For CUSTOM strategy (empty suggestedSymbols) or to supplement templates,
  // pull broker movers so the user has something to browse
  const [moversResult, activeResult] = await Promise.allSettled([
    broker.getMarketMovers?.("stocks") as Promise<{
      gainers: MarketMover[];
      losers: MarketMover[];
    }>,
    broker.getMostActiveStocks?.("volume", 25) as Promise<MostActiveStock[]>,
  ]);

  if (moversResult.status === "fulfilled" && moversResult.value) {
    const { gainers = [], losers = [] } = moversResult.value;
    for (const g of gainers) {
      if (
        g.price >= UNIVERSE_PRICE_MIN &&
        g.price <= UNIVERSE_PRICE_MAX &&
        g.percent_change > 0.5
      ) {
        addStock(g.symbol, "gainer", {
          price: g.price,
          changePct: g.percent_change,
          volume: g.volume,
        });
        moversCount++;
      }
    }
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

  if (activeResult.status === "fulfilled" && activeResult.value) {
    for (const a of activeResult.value) {
      addStock(a.symbol, "most_active", { volume: a.volume });
      activeCount++;
    }
  } else if (activeResult.status === "rejected") {
    errors.push(`Most active: ${activeResult.reason}`);
  }

  // Cache broker-sourced symbols for off-hours reuse
  if (seen.size >= 10) {
    cachedUniverse.symbols = Array.from(seen.keys());
    cachedUniverse.timestamp = Date.now();
    console.log(`[universe-builder] Cached ${cachedUniverse.symbols.length} broker-sourced symbols`);
  }

  // Supplement from cache if broker returned sparse data
  if (seen.size < 15) {
    const cacheAge = Date.now() - cachedUniverse.timestamp;
    if (cachedUniverse.symbols.length > 0 && cacheAge < CACHE_TTL_MS) {
      for (const sym of cachedUniverse.symbols) {
        if (seen.size >= MAX_UNIVERSE_SIZE) break;
        if (!seen.has(sym)) {
          addStock(sym, "cached");
          fallbackCount++;
        }
      }
    }
  }

  // Filter out ETFs, leveraged products — template symbols skip this filter
  const templateSet = new Set(template.suggestedSymbols);
  const filterableSymbols = Array.from(seen.keys()).filter((s) => !templateSet.has(s));
  const excluded = await filterExcludedAssets(filterableSymbols, broker);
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
