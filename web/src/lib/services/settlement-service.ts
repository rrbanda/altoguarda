/**
 * Settlement Service — automated trade outcome scoring
 *
 * Implements the TradingAgents settlement pattern:
 * 1. Detect closed positions without settled reflections
 * 2. Compute raw return, alpha vs benchmark (SPY), R-multiple
 * 3. Create/update trade reflection records
 *
 * This is the automated bridge between position closure and the
 * trade-reflection learning loop.
 */

import { db } from "@/lib/db";
import { positions, proposals, tradeReflections } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";

const DEFAULT_BENCHMARK = "SPY";

export interface TradeOutcome {
  rawReturn: number;       // (exit - entry) / entry
  benchmarkReturn: number; // SPY return over same period
  alphaReturn: number;     // rawReturn - benchmarkReturn
  rMultiple: number;       // (exit - entry) / (entry - stop)
  holdingDays: number;
}

/**
 * Compute trade outcome metrics for a closed position.
 * Alpha is measured against the benchmark (SPY by default) over the same
 * holding period. This mirrors TradingAgents' fetch_returns() function.
 */
export function computeTradeOutcome(params: {
  entryPrice: number;
  exitPrice: number;
  stopPrice: number;
  entryDate: Date;
  exitDate: Date;
  benchmarkEntryPrice?: number;
  benchmarkExitPrice?: number;
}): TradeOutcome {
  const { entryPrice, exitPrice, stopPrice, entryDate, exitDate } = params;

  const rawReturn = (exitPrice - entryPrice) / entryPrice;

  const riskPerShare = Math.abs(entryPrice - stopPrice);
  const rMultiple = riskPerShare > 0
    ? (exitPrice - entryPrice) / riskPerShare
    : 0;

  const holdingDays = Math.max(
    1,
    Math.round((exitDate.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24))
  );

  let benchmarkReturn = 0;
  let alphaReturn = rawReturn;

  if (params.benchmarkEntryPrice && params.benchmarkExitPrice) {
    benchmarkReturn =
      (params.benchmarkExitPrice - params.benchmarkEntryPrice) /
      params.benchmarkEntryPrice;
    alphaReturn = rawReturn - benchmarkReturn;
  }

  return { rawReturn, benchmarkReturn, alphaReturn, rMultiple, holdingDays };
}

/**
 * Find closed positions that don't yet have a settled trade reflection.
 * These need to go through the settlement pipeline.
 */
export async function findUnsettledClosedPositions() {
  const closedPositions = await db
    .select()
    .from(positions)
    .where(eq(positions.status, "CLOSED"));

  const settledReflections = await db
    .select({ positionId: tradeReflections.positionId })
    .from(tradeReflections)
    .where(eq(tradeReflections.status, "SETTLED"));

  const settledIds = new Set(settledReflections.map((r) => r.positionId));

  return closedPositions.filter((p) => !settledIds.has(p.id));
}

/**
 * Create a PENDING reflection for a position that just closed.
 * This pre-populates the trade facts; the LLM reflection step fills in
 * the reflection text, thesis outcome, and lesson later.
 */
export async function createPendingReflection(params: {
  positionId: number;
  symbol: string;
  setupType: string;
  entryPrice: number;
  exitPrice: number;
  entryDate: string;
  exitDate: string;
  exitReason: string;
  stopPrice: number;
  proposalId?: string;
  convictionAtEntry?: string;
  benchmarkEntryPrice?: number;
  benchmarkExitPrice?: number;
}) {
  const outcome = computeTradeOutcome({
    entryPrice: params.entryPrice,
    exitPrice: params.exitPrice,
    stopPrice: params.stopPrice,
    entryDate: new Date(params.entryDate),
    exitDate: new Date(params.exitDate),
    benchmarkEntryPrice: params.benchmarkEntryPrice,
    benchmarkExitPrice: params.benchmarkExitPrice,
  });

  // Retrieve original thesis from proposal if available
  let originalThesis: string | undefined;
  if (params.proposalId) {
    const [proposal] = await db
      .select({ rationale: proposals.rationale, bullCase: proposals.bullCase })
      .from(proposals)
      .where(eq(proposals.proposalId, params.proposalId))
      .limit(1);
    if (proposal) {
      originalThesis = proposal.rationale ?? proposal.bullCase ?? undefined;
    }
  }

  const [reflection] = await db
    .insert(tradeReflections)
    .values({
      positionId: params.positionId,
      proposalId: params.proposalId,
      symbol: params.symbol.toUpperCase(),
      tradeDate: params.exitDate,
      setupType: params.setupType,
      entryPrice: params.entryPrice.toFixed(4),
      exitPrice: params.exitPrice.toFixed(4),
      holdingDays: outcome.holdingDays,
      rawReturn: outcome.rawReturn.toFixed(4),
      alphaReturn: outcome.alphaReturn.toFixed(4),
      benchmarkReturn: outcome.benchmarkReturn.toFixed(4),
      benchmarkSymbol: DEFAULT_BENCHMARK,
      rMultiple: outcome.rMultiple.toFixed(4),
      entryDate: params.entryDate,
      exitDate: params.exitDate,
      exitReason: params.exitReason,
      convictionAtEntry: params.convictionAtEntry,
      originalThesis,
      status: "PENDING",
    })
    .returning();

  return reflection;
}

/**
 * Settle a reflection with the LLM-generated content.
 * Called by the agent after it writes the 2-4 sentence reflection.
 */
export async function settleReflection(
  reflectionId: number,
  data: {
    reflection: string;
    thesisOutcome: string;
    lesson: string;
  }
) {
  const [updated] = await db
    .update(tradeReflections)
    .set({
      reflection: data.reflection,
      thesisOutcome: data.thesisOutcome,
      lesson: data.lesson,
      status: "SETTLED",
      settledAt: new Date(),
    })
    .where(eq(tradeReflections.id, reflectionId))
    .returning();

  return updated;
}

/**
 * Get past context for injection into multi-perspective-analysis.
 * Returns same-ticker lessons (up to nSame) + cross-ticker lessons (up to nCross).
 * This mirrors TradingAgents' get_past_context() function.
 */
export async function getPastContext(
  symbol: string,
  opts?: { nSame?: number; nCross?: number }
) {
  const nSame = opts?.nSame ?? 5;
  const nCross = opts?.nCross ?? 3;

  // Same-ticker settled reflections
  const sameTickerLessons = await db
    .select()
    .from(tradeReflections)
    .where(
      and(
        eq(tradeReflections.symbol, symbol.toUpperCase()),
        eq(tradeReflections.status, "SETTLED")
      )
    )
    .orderBy(tradeReflections.createdAt)
    .limit(nSame);

  // Cross-ticker settled reflections (excluding same ticker)
  const allSettled = await db
    .select()
    .from(tradeReflections)
    .where(eq(tradeReflections.status, "SETTLED"))
    .orderBy(tradeReflections.createdAt)
    .limit(nSame + nCross + 10); // fetch extra to filter

  const crossTickerLessons = allSettled
    .filter((r) => r.symbol !== symbol.toUpperCase())
    .slice(0, nCross);

  return { sameTickerLessons, crossTickerLessons };
}

/**
 * Format past context for agent prompt injection.
 * Returns a string block that can be appended to the analysis prompt.
 */
export function formatPastContextForPrompt(context: {
  sameTickerLessons: Array<{
    symbol: string;
    setupType: string | null;
    rMultiple: string | null;
    thesisOutcome: string | null;
    lesson: string | null;
    tradeDate: string;
  }>;
  crossTickerLessons: Array<{
    symbol: string;
    setupType: string | null;
    rMultiple: string | null;
    thesisOutcome: string | null;
    lesson: string | null;
    tradeDate: string;
  }>;
}): string {
  const lines: string[] = [];

  if (context.sameTickerLessons.length > 0) {
    lines.push("## Past lessons for this ticker:");
    for (const r of context.sameTickerLessons) {
      const rMultiple = r.rMultiple ? `${parseFloat(r.rMultiple) >= 0 ? "+" : ""}${parseFloat(r.rMultiple).toFixed(2)}R` : "?R";
      lines.push(
        `- [${r.symbol}, ${r.setupType ?? "?"}, ${rMultiple}, ${r.thesisOutcome ?? "?"}]: "${r.lesson ?? "No lesson recorded"}"`
      );
    }
    lines.push("");
  }

  if (context.crossTickerLessons.length > 0) {
    lines.push("## Recent cross-ticker lessons:");
    for (const r of context.crossTickerLessons) {
      const rMultiple = r.rMultiple ? `${parseFloat(r.rMultiple) >= 0 ? "+" : ""}${parseFloat(r.rMultiple).toFixed(2)}R` : "?R";
      lines.push(
        `- [${r.symbol}, ${r.setupType ?? "?"}, ${rMultiple}, ${r.thesisOutcome ?? "?"}]: "${r.lesson ?? "No lesson recorded"}"`
      );
    }
  }

  return lines.length > 0
    ? lines.join("\n")
    : "No past reflections available yet.";
}
