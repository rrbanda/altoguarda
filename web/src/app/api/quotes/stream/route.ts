/**
 * GET /api/quotes/stream?symbols=AAPL,MSFT
 * Server-Sent Events — pushes quote updates every 5 seconds
 */

import { NextRequest } from "next/server";
import { getSession } from "@/lib/api/auth-guard";
import { getQuoteService } from "@/lib/services/quote-service";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const symbolsParam = req.nextUrl.searchParams.get("symbols");
  if (!symbolsParam) {
    return new Response("Missing ?symbols= parameter", { status: 400 });
  }

  const symbols = symbolsParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (symbols.length === 0) {
    return new Response("No valid symbols", { status: 400 });
  }

  const encoder = new TextEncoder();
  let cancelled = false;

  const stream = new ReadableStream({
    async start(controller) {
      const quoteService = getQuoteService();

      const send = (data: unknown) => {
        if (cancelled) return;
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          cancelled = true;
        }
      };

      // Initial fetch
      try {
        const quotes = await quoteService.getQuotes(symbols);
        send({ type: "snapshot", quotes });
      } catch (err) {
        send({ type: "error", message: "Initial quote fetch failed" });
      }

      // Poll every 5 seconds
      const interval = setInterval(async () => {
        if (cancelled) {
          clearInterval(interval);
          return;
        }
        try {
          const quotes = await quoteService.getQuotes(symbols);
          send({ type: "update", quotes, timestamp: new Date().toISOString() });
        } catch {
          send({ type: "error", message: "Quote fetch failed" });
        }
      }, 5000);

      // Heartbeat every 30s
      const heartbeat = setInterval(() => {
        if (cancelled) {
          clearInterval(heartbeat);
          return;
        }
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          cancelled = true;
          clearInterval(heartbeat);
        }
      }, 30000);

      // Cleanup on abort
      req.signal.addEventListener("abort", () => {
        cancelled = true;
        clearInterval(interval);
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
