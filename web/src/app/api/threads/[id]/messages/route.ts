/**
 * GET /api/threads/[id]/messages — load Hermes session transcript
 *
 * Converts Hermes messages to assistant-ui ThreadMessageLike format.
 */

import { hermesGet } from "@/lib/hermes-client";

interface HermesMessage {
  role: "user" | "assistant" | "system" | "tool";
  content:
    | string
    | Array<{
        type: string;
        text?: string;
        image_url?: { url: string };
      }>;
  tool_calls?: Array<{
    id: string;
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
  name?: string;
  display_kind?: string;
}

interface ThreadMessageLike {
  role: "user" | "assistant" | "system";
  content: string | Array<Record<string, unknown>>;
  id: string;
  createdAt?: string;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const resp = await hermesGet(
      `/api/sessions/${encodeURIComponent(id)}/messages?order=oldest&limit=500`
    );
    if (!resp.ok) {
      return Response.json({ messages: [] });
    }

    const data = (await resp.json()) as {
      messages: HermesMessage[];
      session_id: string;
    };

    const converted = convertHermesMessages(data.messages);
    return Response.json({
      messages: converted,
      sessionId: data.session_id,
    });
  } catch (e) {
    console.error("[hermes] fetch messages failed:", e);
    return Response.json({ messages: [] });
  }
}

function convertHermesMessages(
  raw: HermesMessage[]
): ThreadMessageLike[] {
  const result: ThreadMessageLike[] = [];
  let pendingToolCalls: Array<{
    callId: string;
    toolName: string;
    args: Record<string, unknown>;
    result?: unknown;
  }> = [];
  let msgIndex = 0;

  for (const msg of raw) {
    if (
      msg.display_kind &&
      !["user", "assistant"].includes(msg.display_kind)
    ) {
      continue;
    }

    if (msg.role === "system") continue;

    if (msg.role === "user") {
      flushToolCalls(result, pendingToolCalls, msgIndex);
      pendingToolCalls = [];

      const text = extractText(msg.content);
      if (!text) continue;

      result.push({
        role: "user",
        content: text,
        id: `msg-${msgIndex++}`,
      });
      continue;
    }

    if (msg.role === "assistant") {
      const text = extractText(msg.content);

      if (msg.tool_calls?.length) {
        for (const tc of msg.tool_calls) {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(tc.function.arguments || "{}");
          } catch {
            /* ignore */
          }
          pendingToolCalls.push({
            callId: tc.id,
            toolName: tc.function.name,
            args,
          });
        }
      }

      if (text) {
        flushToolCalls(result, pendingToolCalls, msgIndex);
        pendingToolCalls = [];

        result.push({
          role: "assistant",
          content: text,
          id: `msg-${msgIndex++}`,
        });
      }
      continue;
    }

    if (msg.role === "tool") {
      const matching = pendingToolCalls.find(
        (tc) => tc.callId === msg.tool_call_id
      );
      if (matching) {
        let resultParsed: unknown;
        try {
          resultParsed =
            typeof msg.content === "string"
              ? JSON.parse(msg.content)
              : msg.content;
        } catch {
          resultParsed = msg.content;
        }
        matching.result = resultParsed;
      }
      continue;
    }
  }

  flushToolCalls(result, pendingToolCalls, msgIndex);
  return result;
}

function flushToolCalls(
  result: ThreadMessageLike[],
  pending: Array<{
    callId: string;
    toolName: string;
    args: Record<string, unknown>;
    result?: unknown;
  }>,
  idx: number
) {
  if (pending.length === 0) return;

  const parts: Array<Record<string, unknown>> = pending.map((tc) => ({
    type: "tool-call",
    toolCallId: tc.callId,
    toolName: tc.toolName,
    args: tc.args,
    result: tc.result ?? { status: "completed" },
  }));

  result.push({
    role: "assistant",
    content: parts,
    id: `msg-${idx}`,
  });
}

function extractText(
  content: string | Array<{ type: string; text?: string }>
): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .filter((p) => p.type === "text" && p.text)
      .map((p) => p.text!)
      .join("\n")
      .trim();
  }
  return "";
}
