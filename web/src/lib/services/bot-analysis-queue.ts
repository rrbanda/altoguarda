/**
 * Bot Analysis Queue — event-driven server-side queue that auto-triggers
 * analysis on pipeline candidates for mechanical/autonomous strategies.
 *
 * Triggered after discover scans complete or candidates are auto-promoted.
 * Processes sequentially (one symbol at a time) with a 2-hour cooldown.
 */

import { desc, eq, and, gte } from "drizzle-orm";
import { db } from "@/lib/db";
import { analysisRuns } from "@/db/schema";
import { getCandidatesByStage } from "./candidate-service";
import { getTradingPlan } from "./trading-plan-service";
import { isMechanical } from "@/lib/strategy-templates";

const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours per symbol
const MIN_ON_DECK_SCORE = 70;

interface QueueEntry {
  symbol: string;
  setupType?: string;
  entryPrice?: number;
  stopPrice?: number;
  targetPrice?: number;
}

let processing = false;
const pendingQueue: QueueEntry[] = [];

function currentETHour(): number {
  const et = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return parseInt(et, 10);
}

async function wasRecentlyAnalyzed(symbol: string): Promise<boolean> {
  const cutoff = new Date(Date.now() - COOLDOWN_MS);
  const recent = await db
    .select({ runId: analysisRuns.runId })
    .from(analysisRuns)
    .where(
      and(
        eq(analysisRuns.symbol, symbol.toUpperCase()),
        gte(analysisRuns.startedAt, cutoff),
      ),
    )
    .limit(1);
  return recent.length > 0;
}

function parseMoney(val: string | null | undefined): number | null {
  if (val == null || val === "") return null;
  const n = parseFloat(String(val).replace(/[$,]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Enqueue pipeline candidates for bot analysis.
 * Called after discover scan completes or after auto-promote.
 */
export async function enqueuePipelineCandidates(): Promise<number> {
  const plan = await getTradingPlan().catch(() => null);
  if (!plan || !isMechanical(plan.automationLevel ?? "assisted")) return 0;

  const hour = currentETHour();
  if (hour < 8 || hour > 16) return 0;

  const [actionable, onDeck] = await Promise.all([
    getCandidatesByStage("ACTIONABLE"),
    getCandidatesByStage("ON_DECK"),
  ]);

  const highScoreOnDeck = onDeck.filter((c) => c.score >= MIN_ON_DECK_SCORE);
  const candidates = [...actionable, ...highScoreOnDeck];

  let enqueued = 0;
  for (const c of candidates) {
    const already = pendingQueue.some((q) => q.symbol === c.symbol);
    if (already) continue;

    const recent = await wasRecentlyAnalyzed(c.symbol);
    if (recent) continue;

    pendingQueue.push({
      symbol: c.symbol,
      setupType: c.setupType ?? undefined,
      entryPrice: parseMoney(c.planEntry) ?? undefined,
      stopPrice: parseMoney(c.planStop) ?? undefined,
      targetPrice: parseMoney(c.planTarget) ?? undefined,
    });
    enqueued++;
  }

  if (enqueued > 0) {
    void processQueue();
  }

  return enqueued;
}

/**
 * Enqueue a single symbol for bot analysis (e.g. after auto-promote).
 */
export async function enqueueSymbol(entry: QueueEntry): Promise<boolean> {
  const plan = await getTradingPlan().catch(() => null);
  if (!plan || !isMechanical(plan.automationLevel ?? "assisted")) return false;

  const hour = currentETHour();
  if (hour < 8 || hour > 16) return false;

  if (pendingQueue.some((q) => q.symbol === entry.symbol)) return false;

  const recent = await wasRecentlyAnalyzed(entry.symbol);
  if (recent) return false;

  pendingQueue.push(entry);
  void processQueue();
  return true;
}

async function processQueue(): Promise<void> {
  if (processing) return;
  processing = true;

  try {
    while (pendingQueue.length > 0) {
      const entry = pendingQueue.shift()!;

      const recent = await wasRecentlyAnalyzed(entry.symbol);
      if (recent) {
        console.log(`[bot-analysis] Skipping ${entry.symbol} (recently analyzed)`);
        continue;
      }

      try {
        const baseUrl =
          process.env.NEXT_PUBLIC_APP_URL ||
          `http://127.0.0.1:${process.env.PORT || 3456}`;
        const apiKey = process.env.AGENT_API_KEY ?? process.env.API_KEY ?? "";

        const resp = await fetch(`${baseUrl}/api/analysis/trigger`, {
          method: "POST",
          headers: {
            "x-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            symbol: entry.symbol,
            setupType: entry.setupType,
            entryPrice: entry.entryPrice,
            stopPrice: entry.stopPrice,
            targetPrice: entry.targetPrice,
            source: "bot",
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          console.log(
            `[bot-analysis] Triggered analysis for ${entry.symbol} (runId: ${data.runId})`,
          );
        } else {
          const text = await resp.text().catch(() => "");
          console.warn(
            `[bot-analysis] Trigger failed for ${entry.symbol}: ${resp.status} ${text}`,
          );
        }
      } catch (err) {
        console.error(`[bot-analysis] Error triggering ${entry.symbol}:`, err);
      }

      // Wait for completion before next (poll DB for status)
      await waitForCompletion(entry.symbol, 300_000);
    }
  } finally {
    processing = false;
  }
}

async function waitForCompletion(
  symbol: string,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const pollInterval = 10_000; // 10 seconds

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollInterval));

    const [latest] = await db
      .select({ status: analysisRuns.status })
      .from(analysisRuns)
      .where(eq(analysisRuns.symbol, symbol.toUpperCase()))
      .orderBy(desc(analysisRuns.startedAt))
      .limit(1);

    if (latest && latest.status !== "RUNNING") return;
  }

  console.warn(`[bot-analysis] Timeout waiting for ${symbol} analysis`);
}

export function getBotAnalysisQueueStatus(): {
  processing: boolean;
  pendingCount: number;
  pendingSymbols: string[];
} {
  return {
    processing,
    pendingCount: pendingQueue.length,
    pendingSymbols: pendingQueue.map((q) => q.symbol),
  };
}
