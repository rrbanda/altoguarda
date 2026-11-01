/**
 * Hermes Agent ChatModel adapter for @assistant-ui/react.
 *
 * Architecture (mirrored from portal):
 *   Browser (React) ←SSE→ Next.js /api/chat (relay) ←HTTP→ Hermes API
 *
 * The /api/chat route transforms Hermes SSE into assistant-ui message
 * stream protocol events (text-start, text-delta, text-end, finish).
 * This adapter sends messages in the portal's UIMessage format and
 * parses the assistant-ui stream protocol response.
 */

import type {
  ChatModelAdapter,
  ChatModelRunOptions,
} from "@assistant-ui/react";

interface UIMessage {
  id: string;
  role: "user" | "assistant";
  parts: Array<{ type: string; text?: string }>;
}

export const hermesModelAdapter: ChatModelAdapter = {
  async *run({ messages, abortSignal }: ChatModelRunOptions) {
    const uiMessages: UIMessage[] = messages.map((m, i) => ({
      id: m.id ?? `msg-${i}`,
      role: m.role as "user" | "assistant",
      parts: m.content
        .filter(
          (p): p is { type: "text"; text: string } => p.type === "text"
        )
        .map((p) => ({ type: "text" as const, text: p.text })),
    }));

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: uiMessages }),
      signal: abortSignal,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(body || `Chat request failed (${response.status})`);
    }

    if (!response.body) {
      throw new Error("No response body from chat API");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulated = "";
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const data = line.slice(6).trim();
          if (!data) continue;

          try {
            const event = JSON.parse(data) as {
              type: string;
              delta?: string;
              finishReason?: string;
            };

            switch (event.type) {
              case "text-delta":
                if (event.delta) {
                  accumulated += event.delta;
                  yield {
                    content: [
                      { type: "text" as const, text: accumulated },
                    ],
                  };
                }
                break;

              case "finish":
                return;

              default:
                break;
            }
          } catch {
            // skip malformed events
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};
