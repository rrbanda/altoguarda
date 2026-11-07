/**
 * GET /api/discover/track-record — pipeline outcome stats
 * POST /api/discover/track-record — trigger outcome resolution
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getTrackRecord,
  resolveOutcomes,
} from "@/lib/services/track-record-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const period =
    (req.nextUrl.searchParams.get("period") as "30d" | "90d" | "all") ?? "all";

  try {
    const stats = await getTrackRecord(period);
    return NextResponse.json(stats);
  } catch (err) {
    console.error("[discover/track-record]", err);
    return NextResponse.json(
      { error: "Failed to compute track record" },
      { status: 500 }
    );
  }
}

export async function POST() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const result = await resolveOutcomes();
    return NextResponse.json(result);
  } catch (err) {
    console.error("[discover/track-record] resolve", err);
    return NextResponse.json(
      { error: "Failed to resolve outcomes" },
      { status: 500 }
    );
  }
}
