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
import { eq, and, desc } from "drizzle-orm";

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

/* ── Agent Reflection Trigger ─────────────────────────────── */

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

/**
 * Build a prompt for the agent to write a trade reflection.
 * The agent receives trade facts and must return structured JSON.
 */
function buildReflectionPrompt(reflection: {
  id: number;
  symbol: string;
  setupType: string | null;
  entryPrice: string | null;
  exitPrice: string | null;
  holdingDays: number | null;
  rawReturn: string | null;
  rMultiple: string | null;
  originalThesis: string | null;
  exitReason: string | null;
  convictionAtEntry: string | null;
}): string {
  const r = reflection;
  const rMultiple = r.rMultiple ? parseFloat(r.rMultiple).toFixed(2) : "unknown";
  const rawReturn = r.rawReturn
    ? `${(parseFloat(r.rawReturn) * 100).toFixed(1)}%`
    : "unknown";
  const isWinner =
    r.rMultiple != null && parseFloat(r.rMultiple) > 0;

  return [
    `Reflect on this completed trade and provide a structured analysis.`,
    ``,
    `## Trade Facts`,
    `- **Symbol:** ${r.symbol}`,
    `- **Setup:** ${r.setupType ?? "Unknown"}`,
    `- **Entry:** $${r.entryPrice ?? "?"} → Exit: $${r.exitPrice ?? "?"}`,
    `- **Return:** ${rawReturn} (${rMultiple}R)`,
    `- **Holding:** ${r.holdingDays ?? "?"} days`,
    `- **Exit Reason:** ${r.exitReason ?? "Unknown"}`,
    `- **Conviction at Entry:** ${r.convictionAtEntry ?? "Not recorded"}`,
    r.originalThesis
      ? `- **Original Thesis:** "${r.originalThesis}"`
      : `- **Original Thesis:** Not recorded`,
    ``,
    `## Your Task`,
    `Write a trade reflection in EXACTLY this JSON format (no markdown, just JSON):`,
    ``,
    `{`,
    `  "reflection": "2-4 sentence reflection on what happened. ${isWinner ? "What worked?" : "What went wrong?"} Was the timing right? Was the sizing appropriate?",`,
    `  "thesisOutcome": "CONFIRMED | PARTIAL | INVALIDATED | INCONCLUSIVE",`,
    `  "lesson": "One concrete, actionable lesson for future trades of this type. Be specific — reference the setup type, sector, or pattern."`,
    `}`,
    ``,
    `Guidelines:`,
    `- thesisOutcome: CONFIRMED if the thesis played out, PARTIAL if partially, INVALIDATED if wrong, INCONCLUSIVE if the trade was stopped out before thesis could be tested.`,
    `- The lesson should be reusable — something the agent can apply to future ${r.setupType ?? ""} trades or ${r.symbol} trades.`,
    `- Be honest about mistakes. A ${rMultiple}R trade ${isWinner ? "may still have execution issues" : "needs root-cause analysis"}.`,
    ``,
    `IMPORTANT: Respond with ONLY the JSON object, no markdown fences, no explanation.`,
  ].join("\n");
}

/**
 * Fire-and-forget call to Hermes to reflect on a PENDING reflection.
 * On success, parses the response and settles the reflection.
 */
export async function triggerAgentReflection(reflectionId: number): Promise<boolean> {
  if (!hermesApiUrl() || !hermesApiKey()) {
    console.warn("[settlement] Cannot trigger agent reflection — HERMES not configured");
    return false;
  }

  const [reflection] = await db
    .select()
    .from(tradeReflections)
    .where(
      and(
        eq(tradeReflections.id, reflectionId),
        eq(tradeReflections.status, "PENDING")
      )
    )
    .limit(1);

  if (!reflection) {
    console.warn(`[settlement] Reflection ${reflectionId} not found or not PENDING`);
    return false;
  }

  try {
    const prompt = buildReflectionPrompt(reflection);

    const resp = await fetch(`${hermesApiUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hermesApiKey()}`,
      },
      body: JSON.stringify({
        model: hermesModel(),
        messages: [
          {
            role: "system",
            content:
              "You are a trading journal analyst. Given trade facts, write structured reflections that help improve future trading decisions. Respond with ONLY valid JSON.",
          },
          { role: "user", content: prompt },
        ],
        stream: false,
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      console.error(`[settlement] Agent responded ${resp.status}: ${body.slice(0, 200)}`);
      return false;
    }

    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      console.error("[settlement] Empty agent response for reflection", reflectionId);
      return false;
    }

    // Parse JSON from agent response (handle markdown fences if present)
    let parsed: { reflection?: string; thesisOutcome?: string; lesson?: string };
    try {
      const jsonStr = content.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
      parsed = JSON.parse(jsonStr);
    } catch {
      console.error("[settlement] Failed to parse agent JSON:", content.slice(0, 300));

      // Mark as FAILED so we don't retry indefinitely
      await db
        .update(tradeReflections)
        .set({ status: "FAILED" })
        .where(eq(tradeReflections.id, reflectionId));
      return false;
    }

    // Validate required fields
    const validOutcomes = ["CONFIRMED", "PARTIAL", "INVALIDATED", "INCONCLUSIVE"];
    if (
      !parsed.reflection ||
      !parsed.thesisOutcome ||
      !validOutcomes.includes(parsed.thesisOutcome) ||
      !parsed.lesson
    ) {
      console.error("[settlement] Invalid reflection structure:", parsed);
      await db
        .update(tradeReflections)
        .set({ status: "FAILED" })
        .where(eq(tradeReflections.id, reflectionId));
      return false;
    }

    await settleReflection(reflectionId, {
      reflection: parsed.reflection,
      thesisOutcome: parsed.thesisOutcome,
      lesson: parsed.lesson,
    });

    console.log(`[settlement] Settled reflection ${reflectionId} for ${reflection.symbol}: ${parsed.thesisOutcome}`);
    return true;
  } catch (err) {
    console.error(`[settlement] Agent reflection failed for ${reflectionId}:`, err);
    return false;
  }
}

/**
 * Full settlement scan — called by background jobs.
 *
 * 1. Find closed positions without reflections → create PENDING
 * 2. Find PENDING reflections → trigger agent to write them
 *
 * Returns counts for monitoring.
 */
export async function runSettlementScan(): Promise<{
  reflectionsCreated: number;
  agentTriggered: number;
}> {
  let reflectionsCreated = 0;
  let agentTriggered = 0;

  // Step 1: Create PENDING reflections for unsettled closed positions
  try {
    const unsettled = await findUnsettledClosedPositions();

    // Also check if a PENDING or FAILED reflection already exists (avoid duplicates)
    const existingPending = await db
      .select({ positionId: tradeReflections.positionId })
      .from(tradeReflections)
      .where(
        eq(tradeReflections.status, "PENDING")
      );
    const pendingIds = new Set(existingPending.map((r) => r.positionId));

    for (const position of unsettled) {
      if (pendingIds.has(position.id)) continue;

      let convictionAtEntry: string | undefined;
      if (position.proposalId) {
        const [proposal] = await db
          .select({ convictionRating: proposals.convictionRating })
          .from(proposals)
          .where(eq(proposals.proposalId, position.proposalId))
          .limit(1);
        convictionAtEntry = proposal?.convictionRating ?? undefined;
      }

      try {
        await createPendingReflection({
          positionId: Number(position.id),
          symbol: position.symbol,
          setupType: position.setupType,
          entryPrice: parseFloat(position.avgEntryPrice),
          exitPrice: position.exitPrice
            ? parseFloat(position.exitPrice)
            : parseFloat(position.avgEntryPrice),
          stopPrice: parseFloat(position.currentStop),
          entryDate: position.entryDate,
          exitDate:
            position.exitDate ?? new Date().toISOString().split("T")[0],
          exitReason: position.exitReason ?? "UNKNOWN",
          proposalId: position.proposalId ?? undefined,
          convictionAtEntry,
        });
        reflectionsCreated++;
      } catch (err) {
        console.error(
          `[settlement] Failed to create reflection for position ${position.id}:`,
          err
        );
      }
    }
  } catch (err) {
    console.error("[settlement] Failed to scan unsettled positions:", err);
  }

  // Step 2: Trigger agent for PENDING reflections (limit batch to avoid flooding)
  const MAX_AGENT_BATCH = 3;
  try {
    const pending = await db
      .select()
      .from(tradeReflections)
      .where(eq(tradeReflections.status, "PENDING"))
      .orderBy(tradeReflections.createdAt)
      .limit(MAX_AGENT_BATCH);

    for (const reflection of pending) {
      const success = await triggerAgentReflection(reflection.id);
      if (success) agentTriggered++;
    }
  } catch (err) {
    console.error("[settlement] Failed to trigger agent reflections:", err);
  }

  return { reflectionsCreated, agentTriggered };
}

/**
 * Get settlement statistics for the dashboard.
 */
export async function getSettlementStats() {
  const all = await db.select().from(tradeReflections);

  const pending = all.filter((r) => r.status === "PENDING");
  const settled = all.filter((r) => r.status === "SETTLED");
  const failed = all.filter((r) => r.status === "FAILED");

  const winners = settled.filter(
    (r) => r.rMultiple && parseFloat(r.rMultiple) > 0
  );
  const totalR = settled.reduce(
    (sum, r) => sum + (r.rMultiple ? parseFloat(r.rMultiple) : 0),
    0
  );
  const avgR = settled.length > 0 ? totalR / settled.length : 0;
  const winRate =
    settled.length > 0 ? (winners.length / settled.length) * 100 : 0;

  const confirmed = settled.filter(
    (r) => r.thesisOutcome === "CONFIRMED"
  ).length;
  const invalidated = settled.filter(
    (r) => r.thesisOutcome === "INVALIDATED"
  ).length;
  const partial = settled.filter(
    (r) => r.thesisOutcome === "PARTIAL"
  ).length;
  const inconclusive = settled.filter(
    (r) => r.thesisOutcome === "INCONCLUSIVE"
  ).length;
  const thesisAccuracy =
    settled.length > 0 ? (confirmed / settled.length) * 100 : 0;

  const totalAlpha = settled.reduce(
    (sum, r) => sum + (r.alphaReturn ? parseFloat(r.alphaReturn) : 0),
    0
  );
  const avgAlpha = settled.length > 0 ? totalAlpha / settled.length : 0;

  // Setup breakdown
  const setupMap = new Map<
    string,
    { count: number; wins: number; totalR: number; lessons: string[] }
  >();
  for (const r of settled) {
    const setup = r.setupType ?? "Unknown";
    const entry = setupMap.get(setup) ?? {
      count: 0,
      wins: 0,
      totalR: 0,
      lessons: [],
    };
    entry.count++;
    if (r.rMultiple && parseFloat(r.rMultiple) > 0) entry.wins++;
    entry.totalR += r.rMultiple ? parseFloat(r.rMultiple) : 0;
    if (r.lesson) entry.lessons.push(r.lesson);
    setupMap.set(setup, entry);
  }

  const setupBreakdown = Array.from(setupMap.entries()).map(([setup, data]) => ({
    setup,
    trades: data.count,
    winRate: data.count > 0 ? (data.wins / data.count) * 100 : 0,
    avgR: data.count > 0 ? data.totalR / data.count : 0,
    topLesson: data.lessons[data.lessons.length - 1] ?? null,
  }));

  return {
    total: all.length,
    pending: pending.length,
    settled: settled.length,
    failed: failed.length,
    winRate,
    avgR,
    thesisAccuracy,
    thesisBreakdown: { confirmed, invalidated, partial, inconclusive },
    avgAlpha,
    setupBreakdown,
  };
}
