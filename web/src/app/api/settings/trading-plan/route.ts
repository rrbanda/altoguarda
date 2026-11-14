import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getTradingPlan,
  upsertTradingPlan,
} from "@/lib/services/trading-plan-service";
import {
  listWatchlist,
  addToWatchlist,
  removeFromWatchlist,
} from "@/lib/services/watchlist-service";
import { getTemplateById } from "@/lib/strategy-templates";
import { rehydrateAndClassify } from "@/lib/services/candidate-rehydrate";
import { db } from "@/lib/db";
import { proposals } from "@/db/schema";
import { eq, and, notInArray } from "drizzle-orm";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const plan = await getTradingPlan();
    return NextResponse.json(plan);
  } catch (err) {
    console.error("[settings] Trading plan GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch trading plan" },
      { status: 500 },
    );
  }
}

export async function PUT(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();

    // Validate automation level
    if (body.automationLevel) {
      const valid = ["manual", "assisted", "mechanical", "autonomous"];
      if (!valid.includes(body.automationLevel)) {
        return NextResponse.json({ error: "Invalid automation level" }, { status: 400 });
      }
      if (body.automationLevel === "autonomous") {
        return NextResponse.json({ error: "Autonomous mode is not yet available" }, { status: 400 });
      }
    }

    // Auto-populate BYOS config and automation level for DAILY_1PCT
    if (body.strategy === "DAILY_1PCT") {
      if (!body.automationLevel) {
        body.automationLevel = "mechanical";
      }
      if (!body.byosConfig) {
        body.byosConfig = {
          rules: [{
            description: "Liquid US equities with average daily range (ADR) >= 1%, strong uptrend above 50 and 200 SMA, relative strength vs SPY positive over 3 months, and average volume > 1M shares",
            entryCondition: "Buy near support (21 EMA or pullback low) when ADR >= 1% and price is in an uptrend above key moving averages",
            exitCondition: "Sell when 1% profit target is reached from entry price on any trading day",
            universe: "US equities, NYSE/NASDAQ, price $10-$500, avg volume > 1M, market cap > $1B",
            lookbackPeriod: "6m",
            profitTarget: 1.0,
            stopLoss: 1.0,
          }],
          agentPromptOverride: `Find up to 20 US stocks suitable for daily 1% scalping. Use these steps:

1. Use run_stock_screen or scan_screen to find stocks matching: price $10-$500, average volume > 1M, market cap > $1B, price above 50 SMA, price above 200 SMA, ADR or ATR(14) >= 1% of price.

2. For the top candidates, use get_historical_data (timeframe 1Day, limit 120) to verify: average daily range (high-low)/close >= 1% over the last 6 months, and that the stock trends upward (higher lows pattern).

3. Rank by: consistency of 1%+ daily range (higher is better), trend quality (clean uptrend preferred), and liquidity (higher volume preferred).

Return the best 20 as a JSON array:
[{"symbol": "AAPL", "rationale": "ADR 1.3%, strong uptrend above all MAs, 1.5M avg volume", "matchScore": 85}, ...]

Sort by matchScore descending. matchScore 0-100.`,
        };
      }
    }

    // When strategy changes, apply the template's riskPreset as riskOverrides
    // so strategy-specific risk params (e.g. minRewardToRisk: 1.0 for DAILY_1PCT) take effect
    if (body.strategy) {
      const tmpl = getTemplateById(body.strategy);
      body.riskOverrides = { ...(body.riskOverrides ?? {}), ...tmpl.riskPreset };
    }

    const previousPlan = await getTradingPlan();
    const plan = await upsertTradingPlan(body);

    // Auto-sync watchlist when plan symbols change
    if (Array.isArray(body.symbols)) {
      try {
        await syncWatchlistToPlan(plan.symbols);
      } catch (syncErr) {
        console.error("[settings] Watchlist sync error:", syncErr);
      }
    }

    // Reactive cleanup when strategy changes
    if (body.strategy && body.strategy !== previousPlan.strategy) {
      try {
        await cleanupOnStrategyChange(plan.strategy);
      } catch (cleanupErr) {
        console.error("[settings] Strategy change cleanup error:", cleanupErr);
      }
    }

    // Reactive cleanup when automation level changes
    if (body.automationLevel && body.automationLevel !== previousPlan.automationLevel) {
      try {
        await rehydrateAndClassify();
        console.log(`[settings] Automation level change → ${body.automationLevel}: re-evaluated pipeline`);
      } catch (cleanupErr) {
        console.error("[settings] Automation level change cleanup error:", cleanupErr);
      }
    }

    return NextResponse.json(plan);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update trading plan";
    console.error("[settings] Trading plan PUT error:", err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

async function cleanupOnStrategyChange(newStrategy: string) {
  const template = getTemplateById(newStrategy);
  const preferredSetups = new Set(template.preferredSetups as string[]);

  // Re-evaluate all active candidates under the new strategy
  // (re-scores, re-classifies action queue, invalidates broken structure)
  const classified = await rehydrateAndClassify();
  console.log(
    `[settings] Strategy change → ${newStrategy}: re-evaluated ${classified.length} candidates`,
  );

  // Expire pending proposals with off-strategy setupType
  if (preferredSetups.size > 0) {
    const preferredArray = [...preferredSetups];
    await db
      .update(proposals)
      .set({ status: "EXPIRED" })
      .where(
        and(
          eq(proposals.status, "PENDING"),
          notInArray(proposals.setupType, preferredArray),
        ),
      );
  }
}

async function syncWatchlistToPlan(planSymbols: string[]) {
  if (planSymbols.length === 0) return;

  const items = await listWatchlist();
  const planSet = new Set(planSymbols.map((s) => s.toUpperCase()));
  const watchlistSymbols = new Set(items.map((i) => i.symbol.toUpperCase()));

  // Add plan symbols not yet on the watchlist
  for (const sym of planSymbols) {
    if (!watchlistSymbols.has(sym.toUpperCase())) {
      await addToWatchlist({ symbol: sym, source: "AGENT_SCAN" });
    }
  }

  // Remove agent-sourced watchlist items no longer in the plan
  for (const item of items) {
    if (item.source === "AGENT_SCAN" && !planSet.has(item.symbol.toUpperCase())) {
      await removeFromWatchlist(item.id);
    }
  }
}
