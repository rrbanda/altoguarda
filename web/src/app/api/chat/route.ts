/**
 * Chat API — relay to Hermes Agent (OpenAI-compatible streaming)
 *
 * Adapted from portal/src/app/api/chat/route.ts agentApiMode().
 * Transforms Hermes SSE chunks into assistant-ui message stream protocol.
 *
 * POST /api/chat
 * Body: { messages: UIMessage[] }
 * Response: SSE stream (assistant-ui v1 protocol)
 */

import { NextRequest } from "next/server";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/api/auth-guard";
import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";
import { getControls } from "@/lib/services/trading-controls";
import { listProposals } from "@/lib/services/proposal-service";
import { computeDiscoverFunnel } from "@/lib/services/discover-funnel";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export const maxDuration = 120;

/** Read at request time — not module scope — so runtime env is used */
function hermesApiUrl() { return process.env.HERMES_API_URL ?? ""; }
function hermesApiKey() { return process.env.HERMES_API_KEY ?? ""; }
function hermesModel() { return process.env.HERMES_MODEL ?? "altoguarda-paper"; }
function hermesTimeout() { return parseInt(process.env.HERMES_TIMEOUT_MS ?? "120000", 10); }

const RATE_LIMIT_MAX = parseInt(process.env.CHAT_RATE_LIMIT_MAX ?? "30", 10);
const RATE_LIMIT_WINDOW = parseInt(
  process.env.CHAT_RATE_LIMIT_WINDOW_MS ?? "60000",
  10
);

async function systemPrompt(): Promise<string> {
  const mode = process.env.TRADING_MODE ?? "PAPER";
  try {
    const [controls, proposalList, funnel, posCount] = await Promise.all([
      getControls().catch(() => null),
      listProposals({ status: "PENDING" }).catch(() => []),
      computeDiscoverFunnel().catch(() => null),
      db.execute(sql`SELECT count(*)::int AS c FROM tracked_positions WHERE status = 'OPEN'`)
        .then((r) => {
          const rows = r.rows ?? r;
          return Number((rows as Record<string, unknown>[])[0]?.c ?? 0);
        })
        .catch(() => 0),
    ]);
    const stages = funnel?.stages ?? { WATCHLIST: 0, ON_DECK: 0, ACTIONABLE: 0 };
    const totalCandidates = stages.WATCHLIST + stages.ON_DECK + stages.ACTIONABLE;
    return HERMES_PROMPTS.chat.systemWithContext(mode, {
      positionCount: posCount,
      regime: controls?.regime ?? "UNKNOWN",
      pendingProposals: Array.isArray(proposalList) ? proposalList.length : 0,
      candidateCount: totalCandidates,
    });
  } catch {
    return HERMES_PROMPTS.chat.system(mode);
  }
}

interface UIMessage {
  id: string;
  role: "user" | "assistant";
  parts: Array<{ type: string; text?: string }>;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (
    !allowRequest(
      clientAddress(req),
      RATE_LIMIT_MAX,
      RATE_LIMIT_WINDOW
    )
  ) {
    return text("Too many messages. Wait a moment, then try again.", 429);
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return text("Send a message to continue.", 400);
  }

  const messages = parseMessages(payload);
  if (!messages || messages.length === 0) {
    return text("Send a message to continue.", 400);
  }

  if (!hermesApiUrl() || !hermesApiKey()) {
    return fallbackResponse(messages);
  }

  return agentApiMode(messages);
}

async function agentApiMode(messages: UIMessage[]) {
  const lastUserText = extractLastUserText(messages);
  if (!lastUserText) {
    return text("Send a message to continue.", 400);
  }

  const apiMessages: Array<{ role: string; content: string }> = [];
  apiMessages.push({ role: "system", content: await systemPrompt() });

  for (const msg of messages) {
    const content = msg.parts
      .filter((p) => p.type === "text" && p.text)
      .map((p) => p.text!)
      .join("\n");
    if (content) apiMessages.push({ role: msg.role, content });
  }

  let resp: Response;
  try {
    resp = await fetch(`${hermesApiUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${hermesApiKey()}`,
      },
      body: JSON.stringify({
        model: hermesModel(),
        messages: apiMessages,
        stream: true,
      }),
      signal: AbortSignal.timeout(hermesTimeout()),
    });
  } catch (e) {
    console.error("[chat] fetch error:", e);
    return text(
      "Could not reach the agent. It may be sleeping — try again in a moment.",
      502
    );
  }

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    console.error("[chat] error:", resp.status, body);
    if (body.includes("Sandbox is not running")) {
      return text(
        "The agent is waking up. Please try again in a few seconds.",
        503
      );
    }
    return text("Could not reach the agent. Try again.", 502);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const textPartId = "text-main";

  const uiStream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      ctrl.enqueue(
        encoder.encode(uiEvent({ type: "text-start", id: textPartId }))
      );

      const reader = resp.body!.getReader();
      let buf = "";
      let finished = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });

          const lines = buf.split("\n");
          buf = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();

            if (
              trimmed.startsWith(":") ||
              trimmed.startsWith("event:")
            )
              continue;
            if (!trimmed.startsWith("data:")) continue;
            const data = trimmed.slice(5).trim();
            if (data === "[DONE]") continue;

            try {
              const chunk = JSON.parse(data);

              if (chunk.object === "hermes.tool.progress") {
                const toolName = chunk.tool || "working";
                const preview = chunk.preview || "";
                ctrl.enqueue(
                  encoder.encode(
                    uiEvent({
                      type: "text-delta",
                      id: textPartId,
                      delta: `\n🔧 *${toolName}*${preview ? `: ${preview}` : ""}\n`,
                    })
                  )
                );
                continue;
              }

              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) {
                ctrl.enqueue(
                  encoder.encode(
                    uiEvent({ type: "text-delta", id: textPartId, delta })
                  )
                );
              }

              const reasoning =
                chunk.choices?.[0]?.delta?.reasoning_content;
              if (reasoning) {
                ctrl.enqueue(
                  encoder.encode(
                    uiEvent({
                      type: "text-delta",
                      id: textPartId,
                      delta: reasoning,
                    })
                  )
                );
              }

              const finish = chunk.choices?.[0]?.finish_reason;
              if (finish && !finished) {
                ctrl.enqueue(
                  encoder.encode(
                    uiEvent({ type: "text-end", id: textPartId })
                  )
                );
                ctrl.enqueue(
                  encoder.encode(
                    uiEvent({
                      type: "finish",
                      finishReason:
                        finish === "stop" || finish === "cancelled"
                          ? "stop"
                          : "error",
                    })
                  )
                );
                finished = true;
              }
            } catch {
              /* skip unparseable chunks */
            }
          }
        }

        if (!finished) {
          ctrl.enqueue(
            encoder.encode(uiEvent({ type: "text-end", id: textPartId }))
          );
          ctrl.enqueue(
            encoder.encode(uiEvent({ type: "finish", finishReason: "stop" }))
          );
        }
      } catch (e) {
        console.error("[chat] stream error:", e);
        ctrl.enqueue(
          encoder.encode(
            uiEvent({
              type: "text-delta",
              id: textPartId,
              delta: "\n\n⚠️ Connection lost.",
            })
          )
        );
        ctrl.enqueue(
          encoder.encode(uiEvent({ type: "text-end", id: textPartId }))
        );
        ctrl.enqueue(
          encoder.encode(uiEvent({ type: "finish", finishReason: "error" }))
        );
      } finally {
        ctrl.close();
      }
    },
  });

  return new Response(uiStream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      "x-vercel-ai-ui-message-stream": "v1",
    },
  });
}

function fallbackResponse(messages: UIMessage[]) {
  const lastText = extractLastUserText(messages) ?? "";
  const encoder = new TextEncoder();
  const textPartId = "text-main";

  const body = `I'm the Altoguarda agent (offline — \`HERMES_API_URL\` not configured).

Set these in \`.env.local\` to connect to the deployed agent:
\`\`\`
HERMES_API_URL=https://altoguarda-paper-api-....opentlc.com/v1
HERMES_API_KEY=<from OpenShift secret>
\`\`\`

Your message: "${lastText.slice(0, 100)}"`;

  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      ctrl.enqueue(
        encoder.encode(uiEvent({ type: "text-start", id: textPartId }))
      );
      ctrl.enqueue(
        encoder.encode(
          uiEvent({ type: "text-delta", id: textPartId, delta: body })
        )
      );
      ctrl.enqueue(
        encoder.encode(uiEvent({ type: "text-end", id: textPartId }))
      );
      ctrl.enqueue(
        encoder.encode(uiEvent({ type: "finish", finishReason: "stop" }))
      );
      ctrl.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
      "x-vercel-ai-ui-message-stream": "v1",
    },
  });
}

/* ── Helpers ────────────────────────────────────────────── */

function uiEvent(payload: Record<string, unknown>): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

function extractLastUserText(messages: UIMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role !== "user") continue;
    for (const part of messages[i].parts) {
      if (part.type === "text" && part.text?.trim()) return part.text.trim();
    }
  }
  return null;
}

const MAX_MESSAGES = 16;
const MAX_CHARS = 8_000;

function parseMessages(value: unknown): UIMessage[] | null {
  if (!value || typeof value !== "object" || !("messages" in value))
    return null;
  const incoming = (value as { messages: unknown }).messages;
  if (!Array.isArray(incoming)) return null;

  const kept: UIMessage[] = [];
  for (const message of incoming.slice(-MAX_MESSAGES)) {
    if (!message || typeof message !== "object") continue;
    const role = (message as { role?: unknown }).role;
    const id = (message as { id?: unknown }).id;
    const parts = (message as { parts?: unknown }).parts;
    if (
      (role !== "user" && role !== "assistant") ||
      typeof id !== "string" ||
      !Array.isArray(parts)
    ) {
      continue;
    }

    const textParts = parts.flatMap((part) => {
      if (
        !part ||
        typeof part !== "object" ||
        (part as { type?: unknown }).type !== "text"
      )
        return [];
      const t = (part as { text?: unknown }).text;
      if (typeof t !== "string") return [];
      const trimmed = t.trim();
      if (!trimmed) return [];
      return [{ type: "text" as const, text: trimmed.slice(0, MAX_CHARS) }];
    });
    if (textParts.length === 0) continue;
    kept.push({ id: id, role: role, parts: textParts });
  }

  return kept;
}

function text(message: string, status: number) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
