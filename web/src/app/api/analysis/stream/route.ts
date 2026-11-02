/**
 * GET /api/analysis/stream?symbol=AMZN
 *
 * SSE endpoint that relays analysis events to the browser.
 *
 * Instead of calling Hermes directly (which would duplicate the trigger
 * route's call), this route subscribes to the shared in-memory event
 * bus. The trigger route streams from Hermes, classifies events into
 * pipeline phases, and publishes them. This route relays them to the
 * browser via SSE.
 *
 * Events sent to the browser:
 * - analysis.started
 * - phase.active: { phase, tool, preview }
 * - phase.tool: { phase, tool, preview }
 * - phase.complete: { phase }
 * - agent.thinking: { text }
 * - agent.writing: { text, phase }
 * - agent.tool: { tool, preview }
 * - analysis.complete
 * - analysis.error: { message }
 */

import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getStream, subscribe, type AnalysisEvent } from "@/lib/analysis-events";

export const maxDuration = 300; // 5 min

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const rawSymbol = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase();
  if (!rawSymbol) {
    return new Response(JSON.stringify({ error: "symbol required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const symbol: string = rawSymbol;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(ctrl) {
      const send = (event: string, data: Record<string, unknown>) => {
        try {
          ctrl.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          // Stream may have been closed by the client
        }
      };

      const analysisStream = getStream(symbol);

      if (!analysisStream) {
        // No active analysis — send a waiting event then poll
        send("analysis.waiting", { symbol, message: "Waiting for analysis to start..." });

        // Poll for the stream to appear (trigger may not have created it yet)
        let pollCount = 0;
        const pollInterval = setInterval(() => {
          pollCount++;
          const s = getStream(symbol);
          if (s) {
            clearInterval(pollInterval);
            replayAndSubscribe(s);
          } else if (pollCount > 30) {
            // Give up after ~15 seconds
            clearInterval(pollInterval);
            send("analysis.error", { message: "Analysis stream not found. Please try again." });
            ctrl.close();
          }
        }, 500);

        // Clean up on abort
        req.signal.addEventListener("abort", () => {
          clearInterval(pollInterval);
          try { ctrl.close(); } catch { /* already closed */ }
        });

        return;
      }

      replayAndSubscribe(analysisStream);

      function replayAndSubscribe(analysisStream: { events: AnalysisEvent[]; completed: boolean }) {
        // Replay any buffered events (client may have connected late)
        for (const evt of analysisStream.events) {
          send(evt.event, evt.data);
        }

        // If already completed, close immediately
        if (analysisStream.completed) {
          ctrl.close();
          return;
        }

        // Subscribe for new events
        const unsubscribe = subscribe(symbol, (evt) => {
          send(evt.event, evt.data);

          // Close when analysis ends
          if (evt.event === "analysis.complete" || evt.event === "analysis.error") {
            unsubscribe();
            // Give client a moment to process the final event
            setTimeout(() => {
              try { ctrl.close(); } catch { /* already closed */ }
            }, 1000);
          }
        });

        // Clean up on client disconnect
        req.signal.addEventListener("abort", () => {
          unsubscribe();
          try { ctrl.close(); } catch { /* already closed */ }
        });

        // Safety timeout — close after 5 minutes regardless
        const safetyTimeout = setTimeout(() => {
          unsubscribe();
          send("analysis.error", { message: "Stream timeout — analysis may still be running" });
          try { ctrl.close(); } catch { /* already closed */ }
        }, 5 * 60 * 1000);

        req.signal.addEventListener("abort", () => clearTimeout(safetyTimeout));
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
