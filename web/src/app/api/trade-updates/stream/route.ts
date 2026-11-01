import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getAlpacaWebSocket } from "@/lib/broker/alpaca-websocket";
import type { TradeUpdate } from "@/lib/broker/types";

/**
 * GET /api/trade-updates/stream
 *
 * SSE (Server-Sent Events) endpoint that bridges Alpaca WebSocket
 * trade_updates to the browser. The WebSocket singleton auto-connects
 * on first subscriber and stays connected for all clients.
 */
export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const ws = getAlpacaWebSocket();
  if (!ws) {
    return NextResponse.json(
      { error: "Alpaca WebSocket not configured" },
      { status: 501 }
    );
  }

  // Ensure WebSocket is connected
  if (ws.connectionState === "disconnected") {
    ws.connect();
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // Send initial connection state
      const stateMsg = `data: ${JSON.stringify({
        type: "connection",
        state: ws.connectionState,
      })}\n\n`;
      controller.enqueue(encoder.encode(stateMsg));

      // Register trade update handler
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

      // Heartbeat every 30s to keep connection alive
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

      // Cleanup when client disconnects
      const cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };

      // The stream will be cancelled when the client disconnects
      controller.enqueue(
        encoder.encode(
          `data: ${JSON.stringify({
            type: "connected",
            message: "Subscribed to trade updates",
            ws_state: ws.connectionState,
          })}\n\n`
        )
      );

      // Store cleanup for cancel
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
