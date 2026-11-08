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
import {
  getActiveCandidates,
  invalidateBrokenCandidates,
} from "@/lib/services/candidate-service";
import { getTemplateById } from "@/lib/strategy-templates";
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

  // Invalidate pipeline candidates whose setupType doesn't match the new strategy
  const active = await getActiveCandidates();
  const mismatchedSymbols = active
    .filter((c) => c.setupType && !preferredSetups.has(c.setupType))
    .map((c) => c.symbol);

  if (mismatchedSymbols.length > 0) {
    await invalidateBrokenCandidates(mismatchedSymbols, "strategy_changed");
    console.log(
      `[settings] Strategy change: invalidated ${mismatchedSymbols.length} off-strategy candidates`,
    );
  }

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
