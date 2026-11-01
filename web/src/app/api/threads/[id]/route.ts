/**
 * Thread CRUD — GET, PATCH, DELETE a Hermes session
 *
 * GET    /api/threads/[id]  — fetch thread metadata
 * PATCH  /api/threads/[id]  — rename or archive/unarchive
 * DELETE /api/threads/[id]  — delete thread
 */

import { hermesGet, hermesPatch, hermesDelete } from "@/lib/hermes-client";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const resp = await hermesGet(
      `/api/sessions/${encodeURIComponent(id)}`
    );
    if (!resp.ok) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    const session = (await resp.json()) as {
      id: string;
      title?: string;
      preview?: string;
      started_at?: number;
      archived?: boolean;
    };
    return Response.json({
      remoteId: session.id,
      title:
        session.title || session.preview?.slice(0, 60) || "Untitled",
      status: session.archived ? "archived" : "regular",
      lastMessageAt: session.started_at
        ? new Date(session.started_at * 1000).toISOString()
        : undefined,
    });
  } catch (e) {
    console.error("[hermes] fetch session failed:", e);
    return Response.json({ error: "fetch_failed" }, { status: 502 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: { title?: string; archived?: boolean };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const resp = await hermesPatch(
      `/api/sessions/${encodeURIComponent(id)}`,
      body
    );
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      console.error(
        "[hermes] patch session failed:",
        resp.status,
        text
      );
      return Response.json(
        { error: "patch_failed" },
        { status: resp.status }
      );
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[hermes] patch session failed:", e);
    return Response.json({ error: "patch_failed" }, { status: 502 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const resp = await hermesDelete(
      `/api/sessions/${encodeURIComponent(id)}`
    );
    if (!resp.ok && resp.status !== 404) {
      return Response.json(
        { error: "delete_failed" },
        { status: resp.status }
      );
    }
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[hermes] delete session failed:", e);
    return Response.json({ error: "delete_failed" }, { status: 502 });
  }
}
