import { requireAuth } from "@/lib/api/auth-guard";
import { getAlpacaWebSocket } from "@/lib/broker/alpaca-websocket";
import type { TradeUpdate } from "@/lib/broker/types";

/**
 * GET /api/trade-updates/stream
 *
 * SSE (Server-Sent Events) endpoint that bridges Alpaca WebSocket
 * trade_updates to the browser. The WebSocket singleton auto-connects
 * on first subscriber and stays connected for all clients.
 *
 * If the WebSocket is unavailable (missing credentials, Node.js
 * runtime limitations), the endpoint still returns a valid SSE stream
 * with heartbeats and a "disconnected" status so the UI degrades
 * gracefully rather than spinning on "Connecting...".
 */
export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const ws = getAlpacaWebSocket();
  const encoder = new TextEncoder();

  // ── No WebSocket available → send a valid SSE stream with status ──
  if (!ws) {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "connected",
              message: "Trade stream SSE active, but broker WebSocket unavailable",
              ws_state: "unavailable",
            })}\n\n`
          )
        );

        const heartbeat = setInterval(() => {
          try {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: "heartbeat",
                  timestamp: new Date().toISOString(),
                  ws_state: "unavailable",
                })}\n\n`
              )
            );
          } catch {
            clearInterval(heartbeat);
          }
        }, 30000);

        (stream as unknown as { _cleanup: () => void })._cleanup = () =>
          clearInterval(heartbeat);
      },
      cancel() {
        (stream as unknown as { _cleanup?: () => void })._cleanup?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  // ── WebSocket available → bridge to SSE ──

  if (ws.connectionState === "disconnected") {
    ws.connect();
  }

  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: "connection",
            state: ws.connectionState,
          })}\n\n`
        )
      );

      const unsubscribe = ws.onTradeUpdate((update: TradeUpdate) => {
        try {
          const msg = `data: ${JSON.stringify({
            type: "trade_update",
            ...update,
          })}\n\n`;
          controller.enqueue(encoder.encode(msg));
        } catch {
          // Stream closed
        }
      });

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "heartbeat",
                timestamp: new Date().toISOString(),
                ws_state: ws.connectionState,
              })}\n\n`
            )
          );
        } catch {
          clearInterval(heartbeat);
        }
      }, 30000);

      const cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };

      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: "connected",
            message: "Subscribed to trade updates",
            ws_state: ws.connectionState,
          })}\n\n`
        )
      );

      (stream as unknown as { _cleanup: () => void })._cleanup = cleanup;
    },
    cancel() {
      const s = stream as unknown as { _cleanup?: () => void };
      s._cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
