/**
 * GET /api/threads — list Hermes sessions
 *
 * Proxies to Hermes dashboard /api/sessions endpoint.
 * Returns threads in assistant-ui RemoteThreadListAdapter format.
 */

import { hermesGet } from "@/lib/hermes-client";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const archived = searchParams.get("archived") === "true";

  try {
    const params = new URLSearchParams({
      limit: "50",
      min_messages: "1",
      order: "recent",
      archived: archived ? "only" : "exclude",
    });
    const resp = await hermesGet(`/api/sessions?${params}`);
    if (!resp.ok) {
      return Response.json({ threads: [] });
    }

    const data = (await resp.json()) as {
      sessions: Array<{
        id: string;
        title?: string;
        preview?: string;
        started_at?: number;
        ended_at?: number;
        message_count?: number;
        archived?: boolean;
      }>;
    };

    const threads = data.sessions.map((s) => ({
      remoteId: s.id,
      title: s.title || s.preview?.slice(0, 60) || "Untitled",
      status: s.archived ? ("archived" as const) : ("regular" as const),
      lastMessageAt:
        s.ended_at || s.started_at
          ? new Date((s.ended_at || s.started_at!) * 1000).toISOString()
          : undefined,
    }));

    return Response.json({ threads });
  } catch (e) {
    console.error("[hermes] list sessions failed:", e);
    return Response.json({ threads: [] });
  }
}
