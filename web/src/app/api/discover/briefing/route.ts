/**
 * GET /api/discover/briefing — Discover pipeline deltas (Phase B2)
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { buildDiscoverBriefing } from "@/lib/services/discover-briefing";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const briefing = await buildDiscoverBriefing();
    return NextResponse.json(briefing);
  } catch (err) {
    console.error("[discover/briefing]", err);
    return NextResponse.json(
      { error: "Failed to build Discover briefing" },
      { status: 500 }
    );
  }
}
