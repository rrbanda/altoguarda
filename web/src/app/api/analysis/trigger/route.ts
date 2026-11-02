/**
 * POST /api/analysis/trigger — trigger on-demand multi-perspective analysis
 *
 * Sends a multi-perspective-analysis prompt to the Hermes agent for a given
 * symbol. The agent runs the full 6-phase pipeline and POSTs the result back
 * as a proposal to /api/proposals when complete.
 *
 * Returns immediately with an analysisRunId so the UI can poll for completion.
 * Mirrors the fire-and-forget pattern from /api/discover/scan.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import {
  getPastContext,
  formatPastContextForPrompt,
} from "@/lib/services/settlement-service";

/* Read at request time — not module scope — so runtime env is used */
function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

/* ── In-memory run tracking (MVP — no DB table needed) ──── */

interface AnalysisRun {
  runId: string;
  symbol: string;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  startedAt: string;
  setupType?: string;
}

const activeRuns = new Map<string, AnalysisRun>();
const abortControllers = new Map<string, AbortController>();

const COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes per symbol

function generateRunId(): string {
  return `ar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function buildAnalysisPrompt(
  symbol: string,
  setupType?: string,
  entryPrice?: number,
  stopPrice?: number,
  targetPrice?: number,
  pastLessons?: string
): string {
  const context = [
    `Run multi-perspective analysis on ${symbol}.`,
    "Use the multi-perspective-analysis skill to execute all 6 phases:",
    "1. Resolve instrument identity (company, sector, industry, exchange)",
    "2. Run all four analyst perspectives (Technical, Fundamental, Sentiment, News) using momentum-mcp tools",
    "3. Conduct the 2-round bull/bear adversarial debate",
    "4. Synthesize the research with the Research Manager",
    "5. Run the 3-way risk debate (Aggressive, Conservative, Neutral)",
    "6. Issue a 5-tier conviction decision (STRONG_BUY / BUY / HOLD / UNDERWEIGHT / SELL)",
    "",
    "After completing all phases, POST the full results as a proposal to the web dashboard.",
    "Use the ALTOGUARDA_API_URL and ALTOGUARDA_API_KEY environment variables.",
    "POST to /api/proposals with all analysis fields populated:",
    "- analystReports (technical, fundamental, sentiment, news — each with summary, signals[], score)",
    "- bullCase, bearCase, debateSummary",
    "- riskAssessment (aggressive, conservative, neutral perspectives + consensus)",
    "- convictionRating, confidence, timeHorizon",
    "- instrumentIdentity (companyName, sector, industry, exchange)",
    "- pastLessonsUsed (if any recalled from below)",
  ];

  if (setupType) context.push(`\nSetup type context: ${setupType}`);
  if (entryPrice) context.push(`Suggested entry: $${entryPrice}`);
  if (stopPrice) context.push(`Suggested stop: $${stopPrice}`);
  if (targetPrice) context.push(`Suggested target: $${targetPrice}`);

  // Inject past lessons from the learning loop
  if (pastLessons && pastLessons !== "No past reflections available yet.") {
    context.push("");
    context.push("# PAST TRADE LESSONS (from the learning loop)");
    context.push("Incorporate these lessons into your analysis. Reference them in pastLessonsUsed.");
    context.push(pastLessons);
  }

  return context.join("\n");
}

/* ── Route handler ──────────────────────────────────────── */

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  if (!hermesApiUrl() || !hermesApiKey()) {
    return NextResponse.json(
      {
        error: "Agent not configured",
        detail:
          "HERMES_API_URL and HERMES_API_KEY must be set to trigger analysis.",
      },
      { status: 503 }
    );
  }

  let body: {
    symbol?: string;
    setupType?: string;
    entryPrice?: number;
    stopPrice?: number;
    targetPrice?: number;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }

  const symbol = body.symbol?.trim().toUpperCase();
  if (!symbol || symbol.length > 10 || !/^[A-Z.]{1,10}$/.test(symbol)) {
    return NextResponse.json(
      { error: "Valid ticker symbol is required (1-10 letters, e.g. AAPL, MSFT)" },
      { status: 400 }
    );
  }

  // Validate ticker against broker — reject invalid symbols before expensive analysis
  try {
    const broker = getBroker();
    const instrument = await broker.getInstrument(symbol);
    if (instrument.isHalted) {
      return NextResponse.json(
        { error: `${symbol} is currently halted. Analysis may be unreliable.`, halted: true },
        { status: 422 }
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("404") || message.includes("not found") || message.includes("Not Found")) {
      return NextResponse.json(
        { error: `Ticker "${symbol}" not found. Check the symbol and try again.` },
        { status: 404 }
      );
    }
    // Broker unreachable — log warning but don't block analysis
    console.warn(`[analysis/trigger] Ticker validation skipped for ${symbol}: ${message}`);
  }

  // Cooldown check — prevent spamming the same symbol
  const existingRun = activeRuns.get(symbol);
  if (existingRun && existingRun.status === "RUNNING") {
    const elapsed = Date.now() - new Date(existingRun.startedAt).getTime();
    if (elapsed < COOLDOWN_MS) {
      return NextResponse.json(
        {
          error: "Analysis already in progress",
          runId: existingRun.runId,
          symbol,
          startedAt: existingRun.startedAt,
        },
        { status: 409 }
      );
    }
  }

  // Create run record
  const run: AnalysisRun = {
    runId: generateRunId(),
    symbol,
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    setupType: body.setupType,
  };
  activeRuns.set(symbol, run);

  // Fire-and-forget: send the analysis prompt to the agent
  triggerAgentAnalysis(
    symbol,
    body.setupType,
    body.entryPrice,
    body.stopPrice,
    body.targetPrice
  ).catch((err) => {
    console.error(`[analysis/trigger] Agent trigger failed for ${symbol}:`, err);
    const r = activeRuns.get(symbol);
    if (r && r.runId === run.runId) {
      r.status = "FAILED";
    }
  });

  return NextResponse.json(
    {
      runId: run.runId,
      status: "RUNNING",
      symbol,
      message: `Analysis triggered for ${symbol}. The AI committee is deliberating.`,
    },
    { status: 202 }
  );
}

/* ── GET for status polling (optional) ──────────────────── */

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol")?.toUpperCase();

  if (symbol) {
    const run = activeRuns.get(symbol);
    if (!run) {
      return NextResponse.json({ status: "NOT_FOUND", symbol }, { status: 404 });
    }
    return NextResponse.json(run);
  }

  // Return all active runs
  const runs = Array.from(activeRuns.values()).sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );
  return NextResponse.json({ runs });
}

/* ── DELETE to cancel a running analysis ────────────────── */

export async function DELETE(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol")?.toUpperCase();
  if (!symbol) {
    return NextResponse.json({ error: "symbol query param required" }, { status: 400 });
  }

  const run = activeRuns.get(symbol);
  if (!run || run.status !== "RUNNING") {
    return NextResponse.json(
      { error: "No running analysis found", symbol },
      { status: 404 }
    );
  }

  run.status = "FAILED";
  // Signal the abort controller if one exists
  const ctrl = abortControllers.get(symbol);
  if (ctrl) {
    ctrl.abort();
    abortControllers.delete(symbol);
  }

  return NextResponse.json({
    runId: run.runId,
    symbol,
    status: "CANCELLED",
    message: `Analysis for ${symbol} has been cancelled.`,
  });
}

/* ── Agent call ─────────────────────────────────────────── */

async function triggerAgentAnalysis(
  symbol: string,
  setupType?: string,
  entryPrice?: number,
  stopPrice?: number,
  targetPrice?: number
) {
  // Fetch past lessons from the learning loop
  let pastLessons: string | undefined;
  try {
    const context = await getPastContext(symbol);
    pastLessons = formatPastContextForPrompt(context);
  } catch (err) {
    console.warn(`[analysis/trigger] Failed to fetch past context for ${symbol}:`, err);
  }

  const prompt = buildAnalysisPrompt(
    symbol,
    setupType,
    entryPrice,
    stopPrice,
    targetPrice,
    pastLessons
  );

  // Create an AbortController so the DELETE handler can cancel this request
  const ac = new AbortController();
  abortControllers.set(symbol, ac);

  // Combine user-cancel with a 5-min timeout
  const timeout = AbortSignal.timeout(300_000);
  timeout.addEventListener("abort", () => ac.abort(timeout.reason), { once: true });

  try {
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
              "You are the Altoguarda trading assistant. Execute the requested multi-perspective analysis precisely, using all 6 phases of the analysis pipeline.",
          },
          { role: "user", content: prompt },
        ],
        stream: false,
      }),
      signal: ac.signal,
    });

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      throw new Error(`Agent responded ${resp.status}: ${body.slice(0, 200)}`);
    }
  } finally {
    abortControllers.delete(symbol);
  }
}
