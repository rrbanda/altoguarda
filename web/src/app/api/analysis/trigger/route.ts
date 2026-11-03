/**
 * POST /api/analysis/trigger — trigger on-demand multi-perspective analysis
 *
 * Sends a multi-perspective-analysis prompt to the Hermes agent (streaming)
 * for a given symbol. Hermes events are parsed, classified into pipeline
 * phases, and published to the shared event bus so the SSE stream route
 * can relay them to the browser in real time.
 *
 * Returns immediately with an analysisRunId so the UI can poll for completion.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBroker } from "@/lib/broker";
import {
  getPastContext,
  formatPastContextForPrompt,
} from "@/lib/services/settlement-service";
import {
  createStream,
  pushEvent,
  classifyPhase,
  inferPhaseFromText,
  type PhaseKey,
} from "@/lib/analysis-events";
import {
  createAnalysisRun,
  updateAnalysisRun,
  extractAnalysisResultJson,
  normalizeConviction,
  listAnalysisRuns,
} from "@/lib/services/analysis-run-service";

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
    "OD-AN-01 — Do NOT POST to /api/proposals and do NOT create trade proposals or place orders.",
    "The human drafts a proposal later via the web UI if they agree with BUY/STRONG_BUY.",
    "When finished, end with a single fenced JSON block (```json ... ```) containing:",
    "- analystReports (technical, fundamental, sentiment, news — each with summary, signals[], score)",
    "- bullCase, bearCase, debateSummary",
    "- riskAssessment (aggressive, conservative, neutral perspectives + consensus)",
    "- convictionRating, confidence, timeHorizon",
    "- instrumentIdentity (companyName, sector, industry, exchange)",
    "- pastLessonsUsed (if any recalled from below)",
    "- entryPrice, stopPrice, targetPrice as absolute numbers when you can state levels (else omit)",
    "- setupType when known",
    "If evidence is too incomplete for a rating, set convictionRating to REVIEW.",
  ];

  if (setupType) context.push(`\nSetup type context: ${setupType}`);
  if (entryPrice) context.push(`Suggested entry: $${entryPrice}`);
  if (stopPrice) context.push(`Suggested stop: $${stopPrice}`);
  if (targetPrice) context.push(`Suggested target: $${targetPrice}`);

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

  // Create run record + event stream (memory + DB — OD-AN-03)
  const run: AnalysisRun = {
    runId: generateRunId(),
    symbol,
    status: "RUNNING",
    startedAt: new Date().toISOString(),
    setupType: body.setupType,
  };
  activeRuns.set(symbol, run);
  createStream(symbol);
  try {
    await createAnalysisRun({
      runId: run.runId,
      symbol,
      setupType: body.setupType,
      entryPriceHint: body.entryPrice,
      stopPriceHint: body.stopPrice,
      targetPriceHint: body.targetPrice,
    });
  } catch (err) {
    console.error(`[analysis/trigger] Failed to persist run ${run.runId}:`, err);
  }

  // Fire-and-forget: stream analysis from Hermes, publish events to bus
  triggerAgentAnalysis(
    symbol,
    run,
    body.setupType,
    body.entryPrice,
    body.stopPrice,
    body.targetPrice
  ).catch(async (err) => {
    console.error(`[analysis/trigger] Agent trigger failed for ${symbol}:`, err);
    const r = activeRuns.get(symbol);
    if (r && r.runId === run.runId) {
      r.status = "FAILED";
    }
    const message = err instanceof Error ? err.message : "Agent trigger failed";
    try {
      await updateAnalysisRun(run.runId, {
        status: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
      });
    } catch (dbErr) {
      console.error(`[analysis/trigger] Failed to mark run failed:`, dbErr);
    }
    pushEvent(symbol, {
      event: "analysis.error",
      data: { message },
    });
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

/* ── GET for status polling ─────────────────────────────── */

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol")?.toUpperCase();
  const persist = req.nextUrl.searchParams.get("persist") === "1";

  if (persist) {
    try {
      const rows = await listAnalysisRuns({
        symbol: symbol || undefined,
        limit: 50,
      });
      return NextResponse.json({ runs: rows });
    } catch (err) {
      console.error("[analysis/trigger] list persisted runs failed:", err);
      return NextResponse.json(
        { error: "Failed to list analysis runs" },
        { status: 500 }
      );
    }
  }

  if (symbol) {
    const run = activeRuns.get(symbol);
    if (!run) {
      return NextResponse.json({ status: "NOT_FOUND", symbol }, { status: 404 });
    }
    return NextResponse.json(run);
  }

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
  const ctrl = abortControllers.get(symbol);
  if (ctrl) {
    ctrl.abort();
    abortControllers.delete(symbol);
  }
  try {
    await updateAnalysisRun(run.runId, {
      status: "CANCELLED",
      errorMessage: "Analysis cancelled by user",
      completedAt: new Date(),
    });
  } catch (err) {
    console.warn(`[analysis/trigger] Cancel persist failed:`, err);
  }
  pushEvent(symbol, {
    event: "analysis.error",
    data: { message: "Analysis cancelled by user" },
  });

  return NextResponse.json({
    runId: run.runId,
    symbol,
    status: "CANCELLED",
    message: `Analysis for ${symbol} has been cancelled.`,
  });
}

/* ── Agent call (streaming + event publishing) ──────────── */

async function triggerAgentAnalysis(
  symbol: string,
  run: AnalysisRun,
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

  const prompt = buildAnalysisPrompt(symbol, setupType, entryPrice, stopPrice, targetPrice, pastLessons);

  // Abort controller for cancel support
  const ac = new AbortController();
  abortControllers.set(symbol, ac);
  const timeout = AbortSignal.timeout(300_000);
  timeout.addEventListener("abort", () => ac.abort(timeout.reason), { once: true });

  // Publish start event
  pushEvent(symbol, {
    event: "analysis.started",
    data: { symbol, timestamp: new Date().toISOString() },
  });

  console.log(`[analysis/${symbol}] Started streaming from Hermes`);

  let currentPhase: PhaseKey | null = null;
  const completedPhases = new Set<PhaseKey>();
  let textBuffer = ""; // rolling window for phase inference
  let fullText = ""; // full assistant text for OD-AN-01 JSON extract
  let chunkCount = 0;

  async function finalizeRun(finishReason: string) {
    if (currentPhase && !completedPhases.has(currentPhase)) {
      completedPhases.add(currentPhase);
      pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
    }
    const phases = Array.from(completedPhases);
    const extracted = extractAnalysisResultJson(fullText);
    const conviction = normalizeConviction(extracted?.convictionRating);
    const status =
      !extracted || !conviction
        ? "REVIEW"
        : conviction === "REVIEW"
          ? "REVIEW"
          : "COMPLETED";
    run.status = status === "REVIEW" ? "COMPLETED" : "COMPLETED";
    try {
      await updateAnalysisRun(run.runId, {
        status,
        convictionRating: conviction,
        resultPayload: extracted,
        transcriptExcerpt: fullText.slice(-8000) || null,
        completedPhases: phases,
        completedAt: new Date(),
      });
    } catch (err) {
      console.error(`[analysis/${symbol}] Persist complete failed:`, err);
    }
    pushEvent(symbol, {
      event: "analysis.complete",
      data: {
        completedPhases: phases,
        finishReason,
        runId: run.runId,
        convictionRating: conviction,
        status,
        hasResultPayload: Boolean(extracted),
      },
    });
  }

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
        stream: true,
      }),
      signal: ac.signal,
    });

    if (!resp.ok || !resp.body) {
      const body = await resp.text().catch(() => "");
      console.error(`[analysis/${symbol}] Hermes error: ${resp.status} — ${body.slice(0, 300)}`);
      throw new Error(`Agent responded ${resp.status}: ${body.slice(0, 200)}`);
    }

    console.log(`[analysis/${symbol}] Hermes stream connected (${resp.status})`);

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith(":") || trimmed.startsWith("event:")) continue;
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload);
          chunkCount++;

          // Log tool events and periodic progress
          if (chunkCount === 1) {
            console.log(`[analysis/${symbol}] First chunk received`);
          }

          // Tool events from Hermes — format: { tool, label?, emoji?, status, toolCallId }
          // NOT the previously-assumed { object: "hermes.tool.progress" }
          if (chunk.tool && chunk.status && !chunk.choices) {
            const toolName = (chunk.tool || "working") as string;
            const preview = (chunk.label || chunk.preview || "") as string;
            const phase = classifyPhase(toolName, preview);
            if (phase) console.log(`[analysis/${symbol}] phase=${phase} tool=${toolName}`);

            if (phase && phase !== currentPhase) {
              if (currentPhase && !completedPhases.has(currentPhase)) {
                completedPhases.add(currentPhase);
                pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
              }
              currentPhase = phase;
              pushEvent(symbol, { event: "phase.active", data: { phase, tool: toolName, preview } });
            } else if (phase) {
              pushEvent(symbol, { event: "phase.tool", data: { phase, tool: toolName, preview } });
            } else {
              pushEvent(symbol, { event: "agent.tool", data: { tool: toolName, preview } });
            }
            continue;
          }

          // Subagent events — Hermes delegates to analyst sub-agents
          if (chunk.object === "subagent.start" || chunk.type === "subagent.start") {
            const name = (chunk.name || chunk.agent || "") as string;
            const phase = inferPhaseFromText(name);
            if (phase && phase !== currentPhase) {
              if (currentPhase && !completedPhases.has(currentPhase)) {
                completedPhases.add(currentPhase);
                pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
              }
              currentPhase = phase;
              pushEvent(symbol, { event: "phase.active", data: { phase, tool: name, preview: `Running ${name}` } });
            }
            continue;
          }

          if (chunk.object === "subagent.complete" || chunk.type === "subagent.complete") {
            const name = (chunk.name || chunk.agent || "") as string;
            const phase = inferPhaseFromText(name);
            if (phase && !completedPhases.has(phase)) {
              completedPhases.add(phase);
              pushEvent(symbol, { event: "phase.complete", data: { phase } });
            }
            continue;
          }

          // Subagent progress
          if (chunk.object === "subagent.progress" || chunk.type === "subagent.progress") {
            const toolName = (chunk.tool || chunk.name || "working") as string;
            const preview = (chunk.preview || chunk.content || "") as string;
            const phase = classifyPhase(toolName, preview) ?? currentPhase;
            if (phase) {
              pushEvent(symbol, { event: "phase.tool", data: { phase, tool: toolName, preview } });
            }
            continue;
          }

          // Status update events
          if (chunk.object === "status.update" || chunk.type === "status.update") {
            const msg = (chunk.message || chunk.status || "") as string;
            const phase = inferPhaseFromText(msg);
            if (phase && phase !== currentPhase) {
              if (currentPhase && !completedPhases.has(currentPhase)) {
                completedPhases.add(currentPhase);
                pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
              }
              currentPhase = phase;
              pushEvent(symbol, { event: "phase.active", data: { phase, tool: "status", preview: msg.slice(0, 100) } });
            }
            continue;
          }

          // Text content delta
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            textBuffer += delta;
            fullText += delta;

            const inferred = inferPhaseFromText(textBuffer);
            if (inferred && inferred !== currentPhase) {
              console.log(`[analysis/${symbol}] phase=${inferred} (from text)`);
              if (currentPhase && !completedPhases.has(currentPhase)) {
                completedPhases.add(currentPhase);
                pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
              }
              currentPhase = inferred;
              pushEvent(symbol, { event: "phase.active", data: { phase: inferred, tool: "writing", preview: delta.slice(0, 100) } });
            }

            pushEvent(symbol, { event: "agent.writing", data: { text: delta, phase: currentPhase } });

            if (textBuffer.length > 500) {
              textBuffer = textBuffer.slice(-200);
            }
          }

          // Reasoning content
          const reasoning = chunk.choices?.[0]?.delta?.reasoning_content;
          if (reasoning) {
            // Also try to infer phase from reasoning
            const inferred = inferPhaseFromText(reasoning);
            if (inferred && inferred !== currentPhase) {
              if (currentPhase && !completedPhases.has(currentPhase)) {
                completedPhases.add(currentPhase);
                pushEvent(symbol, { event: "phase.complete", data: { phase: currentPhase } });
              }
              currentPhase = inferred;
              pushEvent(symbol, { event: "phase.active", data: { phase: inferred, tool: "reasoning", preview: reasoning.slice(0, 100) } });
            }
            pushEvent(symbol, { event: "agent.thinking", data: { text: reasoning } });
          }

          // Finish
          const finish = chunk.choices?.[0]?.finish_reason;
          if (finish) {
            await finalizeRun(finish);
          }
        } catch {
          // Skip unparseable lines
        }
      }
    }

    // Stream ended
    console.log(`[analysis/${symbol}] Stream ended. chunks=${chunkCount} phases=${Array.from(completedPhases).join(",") || "none"} status=${run.status}`);
    if (run.status === "RUNNING") {
      await finalizeRun("stop");
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stream error";
    if (!message.includes("aborted") && !message.includes("cancelled")) {
      try {
        await updateAnalysisRun(run.runId, {
          status: "FAILED",
          errorMessage: message,
          transcriptExcerpt: fullText.slice(-8000) || null,
          completedAt: new Date(),
        });
      } catch (dbErr) {
        console.warn(`[analysis/${symbol}] Failed persist on error:`, dbErr);
      }
      pushEvent(symbol, { event: "analysis.error", data: { message } });
    }
    throw err;
  } finally {
    abortControllers.delete(symbol);
  }
}
