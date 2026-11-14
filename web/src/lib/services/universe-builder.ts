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

/* ── BYOS universe via agent screening ───────────────── */

import type { ByosConfig, ByosRule } from "@/types/trading";
import { upsertTradingPlan } from "@/lib/services/trading-plan-service";

function buildByosScreeningPrompt(rules: ByosRule[]): { system: string; user: string } {
  const ruleText = rules
    .map(
      (r, i) =>
        `Rule ${i + 1}: ${r.description}\n  Entry: ${r.entryCondition}\n  Exit: ${r.exitCondition}${
          r.universe ? `\n  Universe: ${r.universe}` : ""
        }${r.lookbackPeriod ? `\n  Lookback: ${r.lookbackPeriod}` : ""}${
          r.profitTarget != null ? `\n  Profit target: ${r.profitTarget}%` : ""
        }${r.stopLoss != null ? `\n  Stop loss: ${r.stopLoss}%` : ""}`,
    )
    .join("\n\n");

  return {
    system: `You are the Altoguarda universe screening agent. The user has defined custom trading rules (BYOS). Your job is to identify US equities that match these rules using your momentum-mcp tools.

Available tools for screening:
- run_stock_screen: TradingView-style screener with price, volume, MA, RSI, ATR filters
- scan_screen / scan_run_preset: SCANLINE screener for custom technical filters
- get_historical_data: Daily/weekly bars for individual stocks (use to validate candidates)
- get_tv_analysis: TradingView consensus for a symbol
- analyze_technicals: Technical indicator analysis for a symbol

Approach: Use run_stock_screen or scan_screen for bulk filtering first, then validate top candidates with get_historical_data. Do NOT place orders or execute trades. Return ONLY a JSON array.`,
    user: `Screen the US equity market for stocks matching these BYOS rules:\n\n${ruleText}\n\nReturn up to 20 best-matching stocks as a JSON array:\n[{"symbol": "AAPL", "rationale": "...", "matchScore": 85}, ...]\n\nSort by matchScore descending. matchScore is 0-100.`,
  };
}

interface ByosScreenResult {
  symbol: string;
  rationale: string;
  matchScore: number;
}

const BYOS_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export async function buildByosUniverse(
  scanId: string,
  byosConfig: ByosConfig,
): Promise<UniverseBuildResult> {
  const start = Date.now();
  const errors: string[] = [];
  let stocks: UniverseStock[] = [];

  const hermesUrl = process.env.HERMES_API_URL ?? "";
  const hermesKey = process.env.HERMES_API_KEY ?? "";
  const hermesModel = process.env.HERMES_MODEL ?? "altoguarda-paper";

  if (hermesUrl && hermesKey && byosConfig.rules.length > 0) {
    try {
      const prompt = byosConfig.agentPromptOverride
        ? { system: buildByosScreeningPrompt(byosConfig.rules).system, user: byosConfig.agentPromptOverride }
        : buildByosScreeningPrompt(byosConfig.rules);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 120_000);
      const resp = await fetch(`${hermesUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${hermesKey}`,
        },
        body: JSON.stringify({
          model: hermesModel,
          messages: [
            { role: "system", content: prompt.system },
            { role: "user", content: prompt.user },
          ],
          temperature: 0.3,
          max_tokens: 4096,
          stream: true,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (resp.ok && resp.body) {
        // Stream the response to avoid gateway timeouts
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let content = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const d = JSON.parse(payload);
              content += d.choices?.[0]?.delta?.content ?? "";
            } catch { /* skip malformed chunks */ }
          }
        }

        const jsonMatch = content.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed: ByosScreenResult[] = JSON.parse(jsonMatch[0]);
          stocks = parsed
            .filter((r) => r.symbol && typeof r.symbol === "string")
            .map((r) => ({
              symbol: r.symbol.toUpperCase(),
              source: "byos_agent",
              sources: ["byos_agent"],
            }));

          // Cache results for graceful degradation
          try {
            await upsertTradingPlan({
              byosConfig: {
                ...byosConfig,
                screenedSymbols: stocks.map((s) => s.symbol),
                lastScreenedAt: new Date().toISOString(),
              },
            });
          } catch (e) {
            console.warn(`[byos/${scanId}] Failed to cache screening results:`, e);
          }
        } else {
          errors.push("Agent returned no parseable JSON array");
        }
      } else {
        errors.push(`Agent screening failed: ${resp.status}`);
      }
    } catch (err) {
      errors.push(`Agent screening error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Graceful degradation: fall back to cached results
  if (stocks.length === 0 && byosConfig.screenedSymbols?.length) {
    const cacheAge = byosConfig.lastScreenedAt
      ? Date.now() - new Date(byosConfig.lastScreenedAt).getTime()
      : Infinity;
    if (cacheAge < BYOS_CACHE_MAX_AGE_MS) {
      stocks = byosConfig.screenedSymbols.map((sym) => ({
        symbol: sym.toUpperCase(),
        source: "byos_cached",
        sources: ["byos_cached"],
      }));
      errors.push("Using cached BYOS screening results");
    } else {
      errors.push("BYOS cache is stale (>24h) and agent is unavailable");
    }
  }

  return {
    stocks,
    meta: {
      moversCount: 0,
      activeCount: 0,
      fallbackCount: stocks.length,
      totalRaw: stocks.length,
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
