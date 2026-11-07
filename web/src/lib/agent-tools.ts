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
        pivotPrice: w.pivotPrice,
        currentPrice: w.currentPrice ?? null,
        distanceToPivotPct: w.distanceToPivotPct ?? null,
        alertActive: w.alertActive ?? false,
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
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
