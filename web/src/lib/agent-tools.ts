/**
 * Agent tools — dashboard service wrappers for the AI SDK chat route.
 *
 * Each tool calls existing services directly (same process, no network hop).
 * Tool results flow through the AI SDK data stream protocol to assistant-ui,
 * where agentToolkit renders them as structured cards.
 *
 * Security: No tool submits orders, approves proposals, or modifies positions.
 * Those actions flow through the deterministic approval gateway, never chat.
 */

import { tool } from "ai";
import { z } from "zod";
import { db } from "@/lib/db";
import { positions as positionsTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  getTradingPlan,
  upsertTradingPlan,
} from "@/lib/services/trading-plan-service";
import { createProposal } from "@/lib/services/proposal-service";
import {
  computePositionSize,
  type RiskConfig,
} from "@/lib/services/risk-engine";
import { getLatestConfig } from "@/lib/services/config-reader";
import { getCurrentRegime } from "@/lib/services/regime-classifier";

export const agentTools = {
  get_portfolio: tool({
    description:
      "Get all open positions with P&L, stop distance, R-multiple, and days held. Use when the user asks about their portfolio, positions, or how a specific stock is doing.",
    inputSchema: z.object({}),
    execute: async () => {
      const { getBroker } = await import("@/lib/broker");
      const broker = getBroker();
      const [brokerPositions, localPositions] = await Promise.all([
        broker.getPositions().catch(() => []),
        db
          .select()
          .from(positionsTable)
          .where(eq(positionsTable.status, "OPEN"))
          .catch(() => []),
      ]);

      const merged = localPositions.map((lp) => {
        const bp = brokerPositions.find((b) => b.symbol === lp.symbol);
        const entry = parseFloat(lp.avgEntryPrice);
        const current = bp?.currentPrice ?? entry;
        const stop = parseFloat(lp.currentStop);
        const target = lp.targetPrice ? parseFloat(lp.targetPrice) : 0;
        const initialRisk = parseFloat(lp.initialRisk || "0");
        const unrealizedPnl = (current - entry) * lp.quantity;
        const pnlPct = entry > 0 ? ((current - entry) / entry) * 100 : 0;
        const rMultiple =
          initialRisk > 0 ? unrealizedPnl / initialRisk : null;
        const distToStop =
          current > 0 ? ((current - stop) / current) * 100 : 0;
        const daysHeld = lp.entryDate
          ? Math.floor(
              (Date.now() - new Date(lp.entryDate).getTime()) / 86400000,
            )
          : 0;
        return {
          symbol: lp.symbol,
          setupType: lp.setupType,
          quantity: lp.quantity,
          entry: round2(entry),
          current: round2(current),
          stop: round2(stop),
          target: round2(target),
          stopMethod: lp.stopMethod,
          unrealizedPnl: round2(unrealizedPnl),
          pnlPct: round1(pnlPct),
          rMultiple: rMultiple != null ? round1(rMultiple) : null,
          distToStopPct: round1(distToStop),
          daysHeld,
          sector: lp.sector ?? null,
        };
      });

      return {
        positions: merged,
        count: merged.length,
        summary: merged.length === 0
          ? "No open positions."
          : `${merged.length} open position${merged.length > 1 ? "s" : ""}.`,
      };
    },
  }),

  get_risk_summary: tool({
    description:
      "Get current risk exposure: portfolio heat, drawdown, circuit breakers, regime, equity, buying power, and per-position heat breakdown. Use when the user asks about risk, exposure, or portfolio safety.",
    inputSchema: z.object({}),
    execute: async () => {
      const { getBroker } = await import("@/lib/broker");
      const {
        computeHeat,
        computeDailyPnl,
        evaluateCircuitBreakers,
        getHeatLimit,
        DEFAULT_RISK_CONFIG,
      } = await import("@/lib/services/risk-engine");
      const { getCurrentRegime } = await import(
        "@/lib/services/regime-classifier"
      );
      const { getLatestConfig } = await import(
        "@/lib/services/config-reader"
      );
      const { resolvePeakEquity } = await import(
        "@/lib/services/trading-controls"
      );

      const broker = getBroker();
      const [balances, brokerPos, regimeData, configData] = await Promise.all([
        broker.getBalances(),
        broker.getPositions(),
        getCurrentRegime(),
        getLatestConfig(),
      ]);

      const config = configData.config ?? DEFAULT_RISK_CONFIG;
      const localPos = await db
        .select()
        .from(positionsTable)
        .where(eq(positionsTable.status, "OPEN"));

      const heat = computeHeat(
        localPos.map((p) => ({
          quantity: p.quantity,
          avgEntryPrice: parseFloat(p.avgEntryPrice),
          currentStop: parseFloat(p.currentStop),
        })),
        balances.equity,
      );

      const { totalPnl, totalPnlPct } = computeDailyPnl(brokerPos);
      const peakEquity = await resolvePeakEquity(balances.equity);
      const heatLimit = getHeatLimit(regimeData.regime, config);
      const drawdownPct =
        peakEquity > 0
          ? ((peakEquity - balances.equity) / peakEquity) * 100
          : 0;

      const circuitBreakers = evaluateCircuitBreakers({
        dailyPnl: totalPnl,
        equity: balances.equity,
        peakEquity,
        heat,
        regime: regimeData.regime,
        positionCount: brokerPos.length,
        config,
      });

      return {
        equity: round2(balances.equity),
        buyingPower: round2(balances.buyingPower ?? 0),
        cash: round2(balances.cash ?? 0),
        dailyPnl: round2(totalPnl),
        dailyPnlPct: round1(totalPnlPct),
        heatPct: round1(heat * 100),
        heatLimitPct: round1(heatLimit * 100),
        drawdownPct: round1(drawdownPct),
        positionCount: brokerPos.length,
        maxPositions: config.maxPositions,
        regime: regimeData.regime,
        circuitBreakers,
      };
    },
  }),

  list_proposals: tool({
    description:
      "List trade proposals (pending, approved, or rejected). Use when the user asks about proposals, pending trades, or what needs review.",
    inputSchema: z.object({
      status: z
        .enum(["PENDING", "APPROVED", "REJECTED"])
        .optional()
        .describe("Filter by status. Defaults to PENDING."),
    }),
    execute: async ({ status }) => {
      const { listProposals } = await import(
        "@/lib/services/proposal-service"
      );
      const proposals = await listProposals({
        status: status ?? "PENDING",
        limit: 20,
      });

      const items = (proposals as Array<Record<string, unknown>>).map((p) => ({
        proposalId: p.proposalId,
        symbol: p.symbol,
        setupType: p.setupType,
        entryPrice: p.entryPrice,
        stopPrice: p.stopPrice,
        targetPrice: p.targetPrice,
        quantity: p.quantity,
        rewardToRisk: p.rewardToRisk,
        conviction: p.conviction,
        status: p.status,
        createdAt: p.createdAt,
      }));

      return {
        proposals: items,
        count: items.length,
        summary:
          items.length === 0
            ? `No ${(status ?? "PENDING").toLowerCase()} proposals.`
            : `${items.length} ${(status ?? "PENDING").toLowerCase()} proposal${items.length > 1 ? "s" : ""}.`,
      };
    },
  }),

  scan_market: tool({
    description:
      "Trigger a Discover pipeline scan to find new swing trade candidates. The scan runs in the background and results appear on the Discover page. Use when the user asks to scan, find setups, or look for new trades.",
    inputSchema: z.object({}),
    execute: async () => {
      const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3456";
      try {
        const res = await fetch(`${baseUrl}/api/discover/scan`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `auth-session=agent-internal`,
            "x-api-key": process.env.AGENT_API_KEY ?? "",
          },
        });

        if (res.status === 409) {
          return {
            status: "already_running",
            summary: "A scan is already running. Check the Discover page for results.",
          };
        }

        if (!res.ok) {
          const body = await res.text().catch(() => "");
          return {
            status: "error",
            summary: `Scan trigger failed (${res.status}). ${body.slice(0, 200)}`,
          };
        }

        const data = await res.json().catch(() => ({}));
        return {
          status: "started",
          scanId: data.scanId ?? null,
          summary:
            "Market scan started. Results will appear on the Discover page as candidates are found.",
        };
      } catch (err) {
        return {
          status: "error",
          summary: `Could not trigger scan: ${err instanceof Error ? err.message : "unknown error"}`,
        };
      }
    },
  }),

  analyze_stock: tool({
    description:
      "Trigger a multi-perspective analysis for a specific stock symbol. Returns the analysis run ID. Full results appear on the Analysis page. Use when the user asks to analyze, evaluate, or get a detailed view of a specific stock.",
    inputSchema: z.object({
      symbol: z.string().describe("Stock ticker symbol (e.g. AAPL, NVDA)"),
    }),
    execute: async ({ symbol }) => {
      const baseUrl = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3456";
      try {
        const res = await fetch(`${baseUrl}/api/analysis/trigger`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `auth-session=agent-internal`,
            "x-api-key": process.env.AGENT_API_KEY ?? "",
          },
          body: JSON.stringify({ symbol: symbol.toUpperCase() }),
        });

        if (!res.ok) {
          const body = await res.text().catch(() => "");
          return {
            status: "error",
            summary: `Analysis trigger failed for ${symbol.toUpperCase()} (${res.status}). ${body.slice(0, 200)}`,
          };
        }

        const data = await res.json().catch(() => ({}));
        return {
          status: "started",
          runId: data.runId ?? null,
          symbol: symbol.toUpperCase(),
          summary: `Analysis started for ${symbol.toUpperCase()}. View progress on the Analysis page.`,
        };
      } catch (err) {
        return {
          status: "error",
          summary: `Could not trigger analysis: ${err instanceof Error ? err.message : "unknown error"}`,
        };
      }
    },
  }),

  assess_regime: tool({
    description:
      "Get the current market regime assessment (RISK_ON, MODERATE, CAUTIOUS, or OFF) with reasoning, SPY/QQQ change, and VIX level. Use when the user asks about market conditions or regime.",
    inputSchema: z.object({}),
    execute: async () => {
      const { getCurrentRegime } = await import(
        "@/lib/services/regime-classifier"
      );
      const regime = await getCurrentRegime();
      return {
        regime: regime.regime,
        spyChange: regime.spyChange ?? null,
        vixLevel: regime.vixLevel ?? null,
      };
    },
  }),

  get_watchlist: tool({
    description:
      "Get the active watchlist with symbols, pivot prices, and proximity to buy points. Use when the user asks about their watchlist or what's near entry.",
    inputSchema: z.object({}),
    execute: async () => {
      const { listWatchlist } = await import(
        "@/lib/services/watchlist-service"
      );
      const items = await listWatchlist();
      const mapped = (items as Array<Record<string, unknown>>).map((w) => ({
        id: w.id,
        symbol: w.symbol,
        setupType: w.setupType ?? null,
        buyPoint: w.buyPoint ?? null,
        alertPrice: w.alertPrice ?? null,
        currentPrice: w.currentPrice ?? null,
        distancePct: w.distancePct ?? null,
        status: w.status ?? "MONITORING",
        notes: w.notes ?? null,
      }));
      return {
        watchlist: mapped,
        count: mapped.length,
        summary:
          mapped.length === 0
            ? "Watchlist is empty."
            : `${mapped.length} symbol${mapped.length > 1 ? "s" : ""} on watchlist.`,
      };
    },
  }),

  add_to_watchlist: tool({
    description:
      "Add a stock symbol to the user's watchlist with optional buy point, alert price, and notes. Use when the user asks to watch a stock, add it to their watchlist, or track a setup.",
    inputSchema: z.object({
      symbol: z.string().describe("Stock ticker symbol (e.g. AAPL, NVDA)"),
      buyPoint: z.number().optional().describe("Buy point / pivot price level"),
      alertPrice: z.number().optional().describe("Price level to trigger an alert"),
      setupType: z.string().optional().describe("Setup type: VCP, PULLBACK, BREAKOUT, RS_LEADER, SEPA"),
      notes: z.string().optional().describe("Notes about why this is on the watchlist"),
    }),
    execute: async ({ symbol, buyPoint, alertPrice, setupType, notes }) => {
      const { addToWatchlist } = await import("@/lib/services/watchlist-service");
      const item = await addToWatchlist({
        symbol: symbol.toUpperCase(),
        buyPoint,
        alertPrice: alertPrice ?? buyPoint,
        setupType,
        notes,
        source: "MANUAL",
      });
      return {
        added: true,
        symbol: symbol.toUpperCase(),
        id: item.id,
        buyPoint: buyPoint ?? null,
        alertPrice: alertPrice ?? buyPoint ?? null,
        setupType: setupType ?? null,
        summary: `${symbol.toUpperCase()} added to watchlist${buyPoint ? ` with buy point at $${buyPoint}` : ""}.`,
      };
    },
  }),

  remove_from_watchlist: tool({
    description:
      "Remove a stock symbol from the user's watchlist. Use when the user asks to remove a stock from their watchlist or stop watching it.",
    inputSchema: z.object({
      symbol: z.string().describe("Stock ticker symbol to remove (e.g. AAPL, NVDA)"),
    }),
    execute: async ({ symbol }) => {
      const { listWatchlist, removeFromWatchlist } = await import("@/lib/services/watchlist-service");
      const items = await listWatchlist();
      const match = (items as Array<{ id: number; symbol: string }>).find(
        (w) => w.symbol === symbol.toUpperCase()
      );
      if (!match) {
        return {
          removed: false,
          symbol: symbol.toUpperCase(),
          summary: `${symbol.toUpperCase()} is not on the watchlist.`,
        };
      }
      await removeFromWatchlist(match.id);
      return {
        removed: true,
        symbol: symbol.toUpperCase(),
        summary: `${symbol.toUpperCase()} removed from watchlist.`,
      };
    },
  }),

  get_pipeline: tool({
    description:
      "Get Discover pipeline candidates grouped by stage (Watchlist, On Deck, Actionable) with scores and setup types. Use when the user asks about the pipeline, candidates, or what setups are available.",
    inputSchema: z.object({
      stage: z
        .enum(["WATCHLIST", "ON_DECK", "ACTIONABLE"])
        .optional()
        .describe("Filter by pipeline stage. Omit to get all active candidates."),
    }),
    execute: async () => {
      const { getActiveCandidates, getPipelineCounts } = await import(
        "@/lib/services/candidate-service"
      );
      const [candidates, counts] = await Promise.all([
        getActiveCandidates(),
        getPipelineCounts(),
      ]);

      const mapped = (candidates as Array<Record<string, unknown>>)
        .slice(0, 25)
        .map((c) => ({
          symbol: c.symbol,
          score: c.score,
          stage: c.stage,
          setupType: c.setupType ?? null,
          pivotPrice: c.pivotPrice ?? null,
          distanceToPivotPct: c.distanceToPivotPct ?? null,
          explanation: c.explanation
            ? String(c.explanation).slice(0, 120)
            : null,
        }));

      return {
        candidates: mapped,
        counts,
        summary: `Pipeline: ${counts.ACTIONABLE ?? 0} actionable, ${counts.ON_DECK ?? 0} on deck, ${counts.WATCHLIST ?? 0} watchlist.`,
      };
    },
  }),

  get_performance: tool({
    description:
      "Get trading performance statistics: win rate, expectancy, average R, total trades, equity curve direction. Use when the user asks about performance, track record, or how they're doing overall.",
    inputSchema: z.object({}),
    execute: async () => {
      const { computePerformanceStats } = await import(
        "@/lib/services/performance-service"
      );
      try {
        const stats = await computePerformanceStats();
        return stats;
      } catch {
        return { summary: "No completed trades yet — performance stats will appear after the first closed position." };
      }
    },
  }),

  get_quote: tool({
    description:
      "Get a live price quote for a stock symbol. Use when the user asks for a current price or wants to check a specific ticker.",
    inputSchema: z.object({
      symbol: z.string().describe("Stock ticker symbol (e.g. AAPL, NVDA)"),
    }),
    execute: async ({ symbol }) => {
      const { getBroker } = await import("@/lib/broker");
      const broker = getBroker();
      try {
        const quote = await broker.getQuote(symbol.toUpperCase());
        return {
          symbol: symbol.toUpperCase(),
          price: quote.last,
          bid: quote.bid,
          ask: quote.ask,
          change: quote.change,
          changePct: quote.changePct,
          volume: quote.volume,
          timestamp: quote.timestamp,
        };
      } catch {
        return {
          symbol: symbol.toUpperCase(),
          error: "Quote unavailable — market may be closed or symbol not found.",
        };
      }
    },
  }),

  get_trading_plan: tool({
    description:
      "Get the user's current trading plan including their symbol watchlist, strategy type, and risk parameter overrides.",
    inputSchema: z.object({}),
    execute: async () => {
      const plan = await getTradingPlan();
      return {
        name: plan.name,
        strategy: plan.strategy,
        symbols: plan.symbols,
        symbolCount: plan.symbols.length,
        riskOverrides: plan.riskOverrides,
        notes: plan.notes,
        updatedAt: plan.updatedAt.toISOString(),
      };
    },
  }),

  update_trading_plan: tool({
    description:
      "Update the user's trading plan. Can set strategy, symbols, risk overrides, or trader profile. Symbols must be 1-5 uppercase letters, max 50.",
    inputSchema: z.object({
      strategy: z
        .string()
        .optional()
        .describe("Strategy template ID: MOMENTUM_BREAKOUT, TREND_PULLBACK, CONSERVATIVE_RS, or CUSTOM."),
      symbols: z
        .array(z.string())
        .optional()
        .describe("Full list of symbols to set (replaces existing). Use uppercase tickers like AAPL, NVDA, QQQ."),
      riskOverrides: z
        .record(z.string(), z.unknown())
        .optional()
        .describe("Risk parameter overrides. Keys: maxPositions, maxTradeRiskPct, minRewardToRisk, etc."),
      traderProfile: z
        .object({
          experienceLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
          capitalAmount: z.number().optional(),
          riskAppetite: z.enum(["CONSERVATIVE", "MODERATE", "AGGRESSIVE"]).optional(),
          tradingGoal: z.enum(["LEARN", "GROW", "INCOME", "COMPOUND"]).optional(),
          annualReturnTarget: z.number().optional(),
          maxAcceptableLossPct: z.number().optional(),
          completedAt: z.string().optional(),
        })
        .optional()
        .describe("Trader profile: experience, capital, risk appetite, and goal."),
      notes: z.string().optional().describe("Optional notes about the trading plan."),
    }),
    execute: async ({ strategy, symbols, riskOverrides, traderProfile, notes }) => {
      const plan = await upsertTradingPlan({
        strategy,
        symbols,
        riskOverrides: riskOverrides as Record<string, unknown> | undefined,
        traderProfile: traderProfile as Record<string, unknown> | undefined,
        notes,
      });
      return {
        updated: true,
        strategy: plan.strategy,
        name: plan.name,
        symbols: plan.symbols,
        symbolCount: plan.symbols.length,
        riskOverrides: plan.riskOverrides,
      };
    },
  }),

  draft_proposal: tool({
    description:
      "Create a trade proposal for a stock. Runs through the risk gate (15 checks) returning ALLOW, BLOCK, or REQUIRES_REVIEW. Position size is computed automatically. The user must explicitly approve before any order is placed.",
    inputSchema: z.object({
      symbol: z.string().describe("Stock ticker symbol (e.g., AAPL, NVDA)."),
      side: z.enum(["BUY", "SELL"]).describe("Trade direction."),
      setupType: z.string().describe("Setup type: VCP, PULLBACK, BREAKOUT, RS_LEADER, SEPA, PEAD."),
      entryPrice: z.number().describe("Entry price level."),
      stopPrice: z.number().describe("Stop-loss price level."),
      targetPrice: z.number().describe("Profit target price level."),
      rationale: z.string().optional().describe("Why this trade? Brief thesis."),
      catalyst: z.string().optional().describe("What catalyst triggers entry?"),
    }),
    execute: async ({ symbol, side, setupType, entryPrice, stopPrice, targetPrice, rationale, catalyst }) => {
      const { getBroker } = await import("@/lib/broker");
      const broker = getBroker();
      const [balances, regimeData, configData] = await Promise.all([
        broker.getBalances(),
        getCurrentRegime(),
        getLatestConfig(),
      ]);

      const planData = await getTradingPlan();
      const config: RiskConfig = {
        ...configData.config,
        ...(planData.riskOverrides as Partial<RiskConfig>),
      };

      const sizing = computePositionSize({
        equity: balances.equity,
        entryPrice,
        stopPrice,
        regime: regimeData.regime,
        config,
      });

      const result = await createProposal({
        symbol: symbol.toUpperCase(),
        side,
        setupType,
        entryPrice,
        stopPrice,
        targetPrice,
        quantity: sizing.quantity,
        rationale,
        catalyst,
      });

      const rewardToRisk =
        entryPrice !== stopPrice
          ? Math.abs(targetPrice - entryPrice) / Math.abs(entryPrice - stopPrice)
          : 0;

      return {
        proposalId: result.proposalId,
        symbol: symbol.toUpperCase(),
        side,
        setupType,
        entryPrice,
        stopPrice,
        targetPrice,
        quantity: sizing.quantity,
        riskAmount: round2(sizing.riskAmount),
        riskPct: round2(sizing.riskPct * 100),
        rewardToRisk: round2(rewardToRisk),
        riskGateDecision: result.riskGateDecision,
        reasons: result.reasons,
        regime: regimeData.regime,
        equity: round2(balances.equity),
      };
    },
  }),

  morning_briefing: tool({
    description:
      "Get the latest morning briefing content. Use when the user asks for a morning briefing, daily summary, or what happened overnight.",
    inputSchema: z.object({}),
    execute: async () => {
      const { getLatestBriefing } = await import(
        "@/lib/services/briefing-service"
      );
      try {
        const latest = await getLatestBriefing("MORNING");
        if (!latest) {
          return { summary: "No morning briefing available yet today." };
        }
        return {
          summary: latest.summary ?? "Morning briefing available.",
          sections: latest.sections ?? [],
          actionItems: latest.actionItems ?? [],
          regime: latest.regime ?? null,
          generatedAt: latest.generatedAt ?? null,
        };
      } catch {
        return { summary: "Could not load briefings." };
      }
    },
  }),

  suggest_universe: tool({
    description:
      "Suggest a curated list of stocks for a trading strategy based on current market conditions, regime, and broker movers. Use during onboarding or when the user wants to refresh their trading universe.",
    inputSchema: z.object({
      strategy: z
        .string()
        .describe(
          "Strategy template ID: MOMENTUM_BREAKOUT, TREND_PULLBACK, CONSERVATIVE_RS, or CUSTOM.",
        ),
    }),
    execute: async ({ strategy }) => {
      const baseUrl =
        process.env.NEXTAUTH_URL ||
        process.env.NEXT_PUBLIC_APP_URL ||
        "http://localhost:3456";
      try {
        const res = await fetch(`${baseUrl}/api/universe/suggest`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: "auth-session=agent-internal",
            "x-api-key": process.env.AGENT_API_KEY ?? "",
          },
          body: JSON.stringify({ strategy }),
        });
        if (!res.ok) {
          return {
            status: "error",
            summary: `Universe suggestion failed (${res.status}).`,
          };
        }
        const data = await res.json();
        return {
          symbols: data.symbols,
          source: data.source,
          regime: data.regime,
          strategy: data.strategy,
          summary: `Suggested ${data.symbols.length} stocks for ${data.strategy} (source: ${data.source}).`,
        };
      } catch (err) {
        return {
          status: "error",
          summary: `Could not suggest universe: ${err instanceof Error ? err.message : "unknown error"}`,
        };
      }
    },
  }),
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

