/**
 * GET /api/discover/scan/stream?scanId=X — SSE stream of scan progress
 *
 * Connects the browser to the shared scan event bus. Replays any
 * buffered events for late-connecting clients, then streams new
 * events in real time until the scan completes or errors.
 */

import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getScanStream, subscribeScan, type ScanEvent } from "@/lib/scan-events";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const scanId = req.nextUrl.searchParams.get("scanId");
  if (!scanId) {
    return new Response("scanId query param required", { status: 400 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      function send(evt: ScanEvent) {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${evt.event}\ndata: ${JSON.stringify(evt.data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      }

      // Wait for the stream to appear (trigger may still be setting up)
      let attempts = 0;
      const pollInterval = setInterval(() => {
        attempts++;
        const scanStream = getScanStream(scanId);
        if (scanStream || attempts > 30) {
          clearInterval(pollInterval);

          if (!scanStream) {
            send({ event: "scan.error", data: { message: "Scan stream not found" } });
            if (!closed) controller.close();
            return;
          }

          // Replay buffered events
          for (const evt of scanStream.events) {
            send(evt);
          }

          // Subscribe to new events
          const unsub = subscribeScan(scanId, (evt) => {
            send(evt);
            if (evt.event === "scan.complete" || evt.event === "scan.error") {
              setTimeout(() => {
                if (!closed) {
                  closed = true;
                  controller.close();
                }
              }, 500);
            }
          });

          // Already completed?
          if (scanStream.completed && !closed) {
            closed = true;
            controller.close();
          }

          // Safety timeout: 10 minutes
          const timeout = setTimeout(() => {
            unsub();
            if (!closed) {
              send({ event: "scan.error", data: { message: "Stream timeout" } });
              closed = true;
              controller.close();
            }
          }, 10 * 60 * 1000);

          // Client disconnect
          req.signal.addEventListener("abort", () => {
            unsub();
            clearTimeout(timeout);
            closed = true;
          });
        }
      }, 500);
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
