import { db } from "@/lib/db";
import { blockedTrades } from "@/db/schema";
import { desc, sql, gte } from "drizzle-orm";

export async function logBlockedTrade(data: {
  proposalId?: string;
  symbol: string;
  setupType?: string;
  entryPrice?: number;
  stopPrice?: number;
  targetPrice?: number;
  quantity?: number;
  riskAmount?: number;
  regime?: string;
  heatBefore?: number;
  heatAfter?: number;
  heatLimit?: number;
  reasons: string[];
  checks?: unknown;
}): Promise<void> {
  await db.insert(blockedTrades).values({
    proposalId: data.proposalId ?? null,
    symbol: data.symbol,
    setupType: data.setupType ?? null,
    entryPrice: data.entryPrice?.toFixed(4) ?? null,
    stopPrice: data.stopPrice?.toFixed(4) ?? null,
    targetPrice: data.targetPrice?.toFixed(4) ?? null,
    quantity: data.quantity ?? null,
    riskAmount: data.riskAmount?.toFixed(2) ?? null,
    regime: data.regime ?? null,
    heatBefore: data.heatBefore?.toFixed(4) ?? null,
    heatAfter: data.heatAfter?.toFixed(4) ?? null,
    heatLimit: data.heatLimit?.toFixed(4) ?? null,
    reasons: data.reasons,
    checks: data.checks ?? null,
  });
}

export async function getBlockedTrades(limit = 50) {
  return db
    .select()
    .from(blockedTrades)
    .orderBy(desc(blockedTrades.blockedAt))
    .limit(limit);
}

export async function getBlockedTradeStats() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [allRows, weekRows] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(blockedTrades),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(blockedTrades)
      .where(gte(blockedTrades.blockedAt, weekAgo)),
  ]);

  return {
    totalBlocked: allRows[0]?.count ?? 0,
    blockedThisWeek: weekRows[0]?.count ?? 0,
  };
}
