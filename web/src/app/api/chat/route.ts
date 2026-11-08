/**
 * Chat API — Hermes relay with dashboard context
 *
 * Forwards chat messages to the Hermes agent (OpenAI-compatible endpoint).
 * Hermes handles the model, MCP tools (momentum-mcp, dashboard-mcp), and
 * skills. Dashboard context (positions, regime, proposals) is injected via
 * system prompt.
 *
 * Hermes SSE events are converted to AI SDK UIMessage stream format so
 * assistant-ui can render tool progress cards and text.
 *
 * POST /api/chat
 * Body: { messages: UIMessage[] }
 * Response: AI SDK UIMessage stream
 */

import { NextRequest } from "next/server";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
} from "ai";
import { allowRequest, clientAddress } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/api/auth-guard";
import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";
import { getControls } from "@/lib/services/trading-controls";
import { listProposals } from "@/lib/services/proposal-service";
import { computeDiscoverFunnel } from "@/lib/services/discover-funnel";
import { db } from "@/lib/db";
import { sql } from "drizzle-orm";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { getTemplateById } from "@/lib/strategy-templates";
import { isProfileComplete } from "@/lib/trader-profile";
import { resolveThresholdProfile } from "@/lib/threshold-profile";
import type { MarketRegime } from "@/types/trading";

export const maxDuration = 300;

const HERMES_URL =
  process.env.HERMES_API_URL || "http://localhost:11434/v1";
const HERMES_KEY = process.env.HERMES_API_KEY || "";
const HERMES_MODEL = process.env.CHAT_MODEL || "gemini-2.5-pro";

const RATE_LIMIT_MAX = parseInt(process.env.CHAT_RATE_LIMIT_MAX ?? "30", 10);
const RATE_LIMIT_WINDOW = parseInt(
  process.env.CHAT_RATE_LIMIT_WINDOW_MS ?? "60000",
  10,
);

async function systemPrompt(): Promise<string> {
  const mode = process.env.TRADING_MODE ?? "PAPER";
  try {
    const [controls, proposalList, funnel, posCount, plan] = await Promise.all([
      getControls().catch(() => null),
      listProposals({ status: "PENDING" }).catch(() => []),
      computeDiscoverFunnel().catch(() => null),
      db
        .execute(
          sql`SELECT count(*)::int AS c FROM tracked_positions WHERE status = 'OPEN'`,
        )
        .then((r) => {
          const rows = r.rows ?? r;
          return Number(
            (rows as Record<string, unknown>[])[0]?.c ?? 0,
          );
        })
        .catch(() => 0),
      getTradingPlan().catch(() => null),
    ]);
    const stages = funnel?.stages ?? {
      WATCHLIST: 0,
      ON_DECK: 0,
      ACTIONABLE: 0,
    };
    const totalCandidates =
      stages.WATCHLIST + stages.ON_DECK + stages.ACTIONABLE;

    const regime = (controls?.regime ?? "UNKNOWN") as string;
    const template = plan ? getTemplateById(plan.strategy) : null;
    const needsOnboarding = !plan || plan.symbols.length === 0;
    const profileComplete = plan ? isProfileComplete(plan.traderProfile) : false;
    const thresholds = profileComplete && plan
      ? resolveThresholdProfile(plan.traderProfile)
      : null;

    return HERMES_PROMPTS.chat.systemWithContext(mode, {
      positionCount: posCount,
      regime,
      pendingProposals: Array.isArray(proposalList)
        ? proposalList.length
        : 0,
      candidateCount: totalCandidates,
      planSymbols: plan?.symbols ?? [],
      strategy: template
        ? {
            name: template.name,
            scanApproach: template.scanApproach,
            preferredSetups: template.preferredSetups,
            regimeGuidance:
              template.regimeGuidance[regime as MarketRegime] ?? undefined,
          }
        : undefined,
      needsOnboarding,
      needsProfileSetup: !profileComplete,
      traderProfile: profileComplete && plan && thresholds
        ? {
            experienceLevel: plan.traderProfile.experienceLevel,
            capitalAmount: plan.traderProfile.capitalAmount,
            riskAppetite: plan.traderProfile.riskAppetite,
            tradingGoal: plan.traderProfile.tradingGoal,
            profileLabel: thresholds.profileLabel,
            warnings: thresholds.warnings,
          }
        : undefined,
    });
  } catch {
    return HERMES_PROMPTS.chat.system(mode);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  if (
    !allowRequest(clientAddress(req), RATE_LIMIT_MAX, RATE_LIMIT_WINDOW)
  ) {
    return new Response(
      "Too many messages. Wait a moment, then try again.",
      { status: 429 },
    );
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return new Response("Send a message to continue.", { status: 400 });
  }

  const messages = parseMessages(payload);
  if (!messages || messages.length === 0) {
    return new Response("Send a message to continue.", { status: 400 });
  }

  if (!HERMES_KEY) {
    return fallbackResponse(messages);
  }

  const system = await systemPrompt();

  const hermesMessages = [
    { role: "system" as const, content: system },
    ...messages,
  ];

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      await streamHermes(writer, hermesMessages);
    },
    onError: (err) => {
      console.error("[chat] stream error:", err);
      return "An error occurred while processing your message.";
    },
  });

  return createUIMessageStreamResponse({ stream });
}

/* ── Hermes stream relay ──────────────────────────────── */

const HIDDEN_TOOLS = new Set([
  "tool_search",
  "tool_describe",
  "skill_view",
  "web_search",
  "tool_call",
  "mcp__momentum_mcp__scan_list_presets",
]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Writer = { write: (chunk: any) => void };

async function streamHermes(
  writer: Writer,
  messages: Array<{ role: string; content?: string }>,
): Promise<void> {
  const hermesUrl = `${HERMES_URL.replace(/\/+$/, "")}/chat/completions`;
  const res = await fetch(hermesUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${HERMES_KEY}`,
    },
    body: JSON.stringify({
      model: HERMES_MODEL,
      messages,
      stream: true,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    writer.write({
      type: "error",
      errorText: `Agent unavailable (${res.status}). ${body.slice(0, 200)}`,
    });
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) {
    writer.write({ type: "error", errorText: "No response stream." });
    return;
  }

  const finishReason = await consumeHermesStream(reader, writer);
  writer.write({ type: "finish", finishReason });
}

/* ── SSE stream consumer ──────────────────────────────── */

const DASHBOARD_MCP_PREFIX = "mcp__dashboard_mcp__";

async function consumeHermesStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  writer: Writer,
): Promise<"stop" | "length"> {
  const decoder = new TextDecoder();
  let buffer = "";
  let textId = generateId();
  let textStarted = false;
  let stepStarted = false;
  const activeTools = new Map<string, string>();
  let finishReason: "stop" | "length" = "stop";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith("event: ")) continue;
      if (!line.startsWith("data: ")) continue;
      const dataStr = line.slice(6).trim();
      if (dataStr === "[DONE]") continue;

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(dataStr);
      } catch {
        continue;
      }

      // Hermes tool progress events
      if ("tool" in data && "status" in data && "toolCallId" in data) {
        const toolName = String(data.tool);
        const toolCallId = String(data.toolCallId);
        const status = String(data.status);
        const label = data.label ? String(data.label) : toolName;

        if (HIDDEN_TOOLS.has(toolName)) continue;

        if (status === "running" && !activeTools.has(toolCallId)) {
          if (!stepStarted) {
            writer.write({ type: "start-step" });
            stepStarted = true;
          }
          activeTools.set(toolCallId, toolName);
          writer.write({ type: "tool-input-start", toolCallId, toolName, dynamic: true });
          writer.write({ type: "tool-input-available", toolCallId, toolName, input: { label: toolDisplayLabel(toolName) }, dynamic: true });
        } else if (status === "completed" && activeTools.has(toolCallId)) {
          writer.write({ type: "tool-output-available", toolCallId, output: { status: "completed", label: toolDisplayLabel(toolName) }, dynamic: true });
          activeTools.delete(toolCallId);
          emitDashboardSync(writer, toolName);
        }
        continue;
      }

      // Standard Chat Completions chunks
      if ("choices" in data && Array.isArray(data.choices)) {
        const choice = (data.choices as Array<Record<string, unknown>>)[0];
        if (!choice) continue;

        const delta = choice.delta as Record<string, unknown> | undefined;
        const fr = choice.finish_reason as string | null;

        if (delta?.content && typeof delta.content === "string") {
          if (!stepStarted) {
            writer.write({ type: "start-step" });
            stepStarted = true;
          }
          if (!textStarted) {
            writer.write({ type: "text-start", id: textId });
            textStarted = true;
          }
          writer.write({ type: "text-delta", id: textId, delta: delta.content });
        }

        if (fr === "stop" || fr === "length") {
          finishReason = fr;
          if (textStarted) {
            writer.write({ type: "text-end", id: textId });
            textStarted = false;
          }
          if (stepStarted) {
            writer.write({ type: "finish-step" });
            stepStarted = false;
          }
        }
      }
    }
  }

  // Clean up dangling state
  if (textStarted) writer.write({ type: "text-end", id: textId });
  if (stepStarted) writer.write({ type: "finish-step" });

  return finishReason;
}

function emitDashboardSync(writer: Writer, toolName: string): void {
  if (!toolName.startsWith(DASHBOARD_MCP_PREFIX)) return;
  const baseName = toolName.slice(DASHBOARD_MCP_PREFIX.length);

  if (baseName === "add_to_watchlist" || baseName === "remove_from_watchlist") {
    writer.write({
      type: "data",
      data: [{ type: "watchlist-updated" }],
    } as unknown as Parameters<Writer["write"]>[0]);
  }

  if (baseName === "update_trading_plan") {
    writer.write({
      type: "data",
      data: [{ type: "trading-plan-updated" }],
    } as unknown as Parameters<Writer["write"]>[0]);
  }

  if (baseName === "draft_proposal") {
    writer.write({
      type: "data",
      data: [{ type: "proposal-drafted" }],
    } as unknown as Parameters<Writer["write"]>[0]);
  }
}

function toolDisplayLabel(name: string): string {
  const labels: Record<string, string> = {
    get_trading_plan: "Reading trading plan",
    update_trading_plan: "Updating trading plan",
    draft_proposal: "Drafting trade proposal",
    get_watchlist: "Reading watchlist",
    add_to_watchlist: "Adding to watchlist",
    remove_from_watchlist: "Removing from watchlist",
  };
  const baseName = name.startsWith(DASHBOARD_MCP_PREFIX)
    ? name.slice(DASHBOARD_MCP_PREFIX.length)
    : name;
  return labels[baseName] ?? baseName.replace(/_/g, " ");
}

/* ── Fallback when no API key configured ──────────────── */

function fallbackResponse(messages: Array<{ role: string; content: string }>) {
  const lastText =
    messages
      .filter((m) => m.role === "user")
      .pop()
      ?.content?.slice(0, 100) ?? "";

  const body = `I'm the Altoguarda agent (offline — no API key configured).

Set \`HERMES_API_URL\` and \`HERMES_API_KEY\` in \`.env.local\` to connect the agent.

Your message: "${lastText}"`;

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const id = generateId();
      writer.write({ type: "start-step" });
      writer.write({ type: "text-start", id });
      writer.write({ type: "text-delta", id, delta: body });
      writer.write({ type: "text-end", id });
      writer.write({ type: "finish-step" });
      writer.write({ type: "finish", finishReason: "stop" });
    },
  });

  return createUIMessageStreamResponse({ stream });
}

/* ── Message parsing ──────────────────────────────────── */

const MAX_MESSAGES = 16;
const MAX_CHARS = 8_000;

function parseMessages(
  value: unknown,
): Array<{ role: "user" | "assistant"; content: string }> | null {
  if (!value || typeof value !== "object" || !("messages" in value))
    return null;
  const incoming = (value as { messages: unknown }).messages;
  if (!Array.isArray(incoming)) return null;

  const kept: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const message of incoming.slice(-MAX_MESSAGES)) {
    if (!message || typeof message !== "object") continue;
    const role = (message as { role?: unknown }).role;
    if (role !== "user" && role !== "assistant") continue;

    let content = "";
    const parts = (message as { parts?: unknown }).parts;
    if (Array.isArray(parts)) {
      content = parts
        .filter(
          (p: unknown) =>
            p &&
            typeof p === "object" &&
            (p as { type?: string }).type === "text" &&
            typeof (p as { text?: unknown }).text === "string",
        )
        .map((p: unknown) => (p as { text: string }).text.trim())
        .join("\n");
    } else if (typeof (message as { content?: unknown }).content === "string") {
      content = ((message as { content: string }).content ?? "").trim();
    }

    if (!content) continue;
    kept.push({
      role: role as "user" | "assistant",
      content: content.slice(0, MAX_CHARS),
    });
  }

  return kept.length > 0 ? kept : null;
}
