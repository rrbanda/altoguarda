/**
 * GET /api/pipeline/hermes — proxy Hermes cron jobs and health
 *
 * Returns Hermes scheduled jobs (with last-run state) and detailed health info.
 * Tries /api/jobs then /api/crons (Hermes convention varies by version).
 * Falls back gracefully when Hermes is not configured or unreachable.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { hermesGet, hermesDashboardUrl } from "@/lib/hermes-client";

async function fetchJobs(): Promise<unknown[]> {
  for (const path of ["/api/jobs", "/api/crons"]) {
    try {
      const res = await hermesGet(path);
      if (!res.ok) continue;
      const data = await res.json();
      const list = Array.isArray(data)
        ? data
        : data.jobs ?? data.crons ?? data.data ?? [];
      if (Array.isArray(list)) return list;
    } catch {
      continue;
    }
  }
  return [];
}

async function fetchHealth(): Promise<unknown | null> {
  for (const path of ["/health/detailed", "/health"]) {
    try {
      const res = await hermesGet(path);
      if (res.ok) return await res.json();
    } catch {
      continue;
    }
  }
  return null;
}

async function fetchSessions(limit = 10): Promise<unknown[]> {
  try {
    const res = await hermesGet(`/api/sessions?limit=${limit}&include_children=false`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data)
      ? data
      : data.sessions ?? data.data ?? [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  if (!hermesDashboardUrl()) {
    return NextResponse.json({
      available: false,
      jobs: [],
      sessions: [],
      health: null,
      message: "Hermes not configured",
    });
  }

  try {
    const [jobs, health, sessions] = await Promise.all([
      fetchJobs(),
      fetchHealth(),
      fetchSessions(15),
    ]);

    return NextResponse.json({
      available: true,
      jobs,
      sessions,
      health,
    });
  } catch (err) {
    console.error("[pipeline] Hermes fetch error:", err);
    return NextResponse.json({
      available: false,
      jobs: [],
      sessions: [],
      health: null,
      message: err instanceof Error ? err.message : "Hermes unreachable",
    });
  }
}
