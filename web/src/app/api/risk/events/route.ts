/**
 * GET /api/risk/events — risk event log with pagination
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listRiskEvents, countRiskEvents } from "@/lib/services/risk-events";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const limit = Math.min(
    parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10),
    200
  );
  const offset = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  const type = req.nextUrl.searchParams.get("type") ?? undefined;

  const [events, total] = await Promise.all([
    listRiskEvents({ limit, offset, type }),
    countRiskEvents({ type }),
  ]);

  return NextResponse.json({ events, total, limit, offset });
}
