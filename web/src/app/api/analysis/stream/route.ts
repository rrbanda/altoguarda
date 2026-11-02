/**
 * GET /api/analysis/stream?symbol=AMZN
 *
 * SSE endpoint that relays real Hermes agent events to the browser
 * during an active analysis run. The browser connects via EventSource
 * after triggering an analysis.
 *
 * Hermes sends SSE chunks (stream: true) with:
 * - hermes.tool.progress: { tool, preview }
 * - standard delta.content text
 * - finish_reason on completion
 *
 * This route maps those to structured phase events:
 * - phase.active: { phase, tool, preview }
 * - phase.tool_complete: { phase, tool, summary, duration }
 * - agent.thinking: { text }
 * - agent.writing: { text }
 * - analysis.complete
 * - analysis.error: { message }
 */

import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getPastContext,
  formatPastContextForPrompt,
} from "@/lib/services/settlement-service";

export const maxDuration = 300; // 5 min — analysis can take a while

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

/* ── Phase Classification ──────────────────────────────── */

type PhaseKey = "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk";

function classifyPhase(toolName: string, preview: string): PhaseKey | null {
  const t = toolName.toLowerCase();
  const p = preview.toLowerCase();

  if (
    t.includes("chart") || t.includes("rsi") || t.includes("macd") ||
    t.includes("volume") || t.includes("trend") || t.includes("sma") ||
    t.includes("ema") || t.includes("bollinger") || t.includes("atr") ||
    p.includes("technical") || p.includes("relative strength") ||
    p.includes("moving average") || p.includes("support") || p.includes("resistance")
  ) return "technical";

  if (
    t.includes("earning") || t.includes("revenue") || t.includes("balance") ||
    t.includes("financial") || t.includes("valuation") || t.includes("pe_ratio") ||
    t.includes("fundamentals") || t.includes("income") || t.includes("cash_flow") ||
    p.includes("fundamental") || p.includes("margin") || p.includes("eps") ||
    p.includes("revenue") || p.includes("earnings")
  ) return "fundamental";

  if (
    t.includes("sentiment") || t.includes("options") || t.includes("put_call") ||
    t.includes("short_interest") || t.includes("social") || t.includes("reddit") ||
    p.includes("sentiment") || p.includes("options flow") || p.includes("put/call")
  ) return "sentiment";

  if (
    t.includes("news") || t.includes("sec") || t.includes("filing") ||
    t.includes("catalyst") || t.includes("headline") || t.includes("article") ||
    p.includes("news") || p.includes("headline") || p.includes("filing") ||
    p.includes("sec") || p.includes("catalyst")
  ) return "news";

  if (
    p.includes("bull") || p.includes("bear") || p.includes("debate") ||
    p.includes("synthesis") || p.includes("adversarial")
  ) return "debate";

  if (
    p.includes("risk") || p.includes("aggressive") || p.includes("conservative") ||
    p.includes("position size") || p.includes("drawdown")
  ) return "risk";

  return null;
}

/**
 * Infer phase from text content (message.delta) when no tool events.
 * This handles cases where the agent writes narrative without tool calls.
 */
function inferPhaseFromText(text: string): PhaseKey | null {
  const t = text.toLowerCase();
  if (t.includes("technical analysis") || t.includes("chart pattern")) return "technical";
  if (t.includes("fundamental analysis") || t.includes("earnings") || t.includes("valuation")) return "fundamental";
  if (t.includes("sentiment analysis") || t.includes("options flow")) return "sentiment";
  if (t.includes("news analysis") || t.includes("recent news") || t.includes("catalyst")) return "news";
  if (t.includes("bull case") || t.includes("bear case") || t.includes("debate")) return "debate";
  if (t.includes("risk assessment") || t.includes("position sizing") || t.includes("risk panel")) return "risk";
  return null;
}

/* ── Prompt builder (same as trigger but for streaming) ── */

function buildAnalysisPrompt(
  symbol: string,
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

  if (pastLessons && pastLessons !== "No past reflections available yet.") {
    context.push("");
    context.push("# PAST TRADE LESSONS (from the learning loop)");
    context.push("Incorporate these lessons into your analysis. Reference them in pastLessonsUsed.");
    context.push(pastLessons);
  }

  return context.join("\n");
}

/* ── SSE Route Handler ─────────────────────────────────── */

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const symbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  if (!symbol) {
    return new Response(JSON.stringify({ error: "symbol required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!hermesApiUrl() || !hermesApiKey()) {
    return new Response(JSON.stringify({ error: "Agent not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Fetch past lessons
  let pastLessons: string | undefined;
  try {
    const context = await getPastContext(symbol);
    pastLessons = formatPastContextForPrompt(context);
  } catch {
    // Non-fatal
  }

  const prompt = buildAnalysisPrompt(symbol, pastLessons);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (event: string, data: Record<string, unknown>) => {
        ctrl.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      // Send initial event
      send("analysis.started", { symbol, timestamp: new Date().toISOString() });

      let currentPhase: PhaseKey | null = null;
      const completedPhases = new Set<PhaseKey>();
      let textBuffer = "";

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
          signal: AbortSignal.timeout(300_000),
        });

        if (!resp.ok || !resp.body) {
          const body = await resp.text().catch(() => "");
          send("analysis.error", { message: `Agent responded ${resp.status}: ${body.slice(0, 200)}` });
          ctrl.close();
          return;
        }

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

              // Tool progress events from Hermes
              if (chunk.object === "hermes.tool.progress") {
                const toolName = (chunk.tool || "working") as string;
                const preview = (chunk.preview || "") as string;
                const phase = classifyPhase(toolName, preview);

                if (phase && phase !== currentPhase) {
                  if (currentPhase && !completedPhases.has(currentPhase)) {
                    completedPhases.add(currentPhase);
                    send("phase.complete", { phase: currentPhase });
                  }
                  currentPhase = phase;
                  send("phase.active", { phase, tool: toolName, preview });
                } else if (phase) {
                  send("phase.tool", { phase, tool: toolName, preview });
                } else {
                  send("agent.tool", { tool: toolName, preview });
                }
                continue;
              }

              // Text content delta
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) {
                textBuffer += delta;

                // Try to infer phase from accumulated text
                const inferred = inferPhaseFromText(textBuffer);
                if (inferred && inferred !== currentPhase) {
                  if (currentPhase && !completedPhases.has(currentPhase)) {
                    completedPhases.add(currentPhase);
                    send("phase.complete", { phase: currentPhase });
                  }
                  currentPhase = inferred;
                  send("phase.active", { phase: inferred, tool: "writing", preview: delta.slice(0, 100) });
                }

                send("agent.writing", { text: delta, phase: currentPhase });

                // Reset buffer periodically
                if (textBuffer.length > 500) {
                  textBuffer = textBuffer.slice(-200);
                }
              }

              // Reasoning content
              const reasoning = chunk.choices?.[0]?.delta?.reasoning_content;
              if (reasoning) {
                send("agent.thinking", { text: reasoning });
              }

              // Finish
              const finish = chunk.choices?.[0]?.finish_reason;
              if (finish) {
                // Mark remaining phases complete
                if (currentPhase && !completedPhases.has(currentPhase)) {
                  completedPhases.add(currentPhase);
                  send("phase.complete", { phase: currentPhase });
                }
                send("analysis.complete", {
                  completedPhases: Array.from(completedPhases),
                  finishReason: finish,
                });
              }
            } catch {
              // Skip unparseable lines
            }
          }
        }

        // Stream ended without explicit finish
        if (!completedPhases.has("risk")) {
          send("analysis.complete", {
            completedPhases: Array.from(completedPhases),
            finishReason: "stop",
          });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Stream error";
        send("analysis.error", { message });
      } finally {
        ctrl.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
