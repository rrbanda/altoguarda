/**
 * GET /api/briefings/[id] — single briefing by ID
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getBriefingById } from "@/lib/services/briefing-service";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    const briefing = await getBriefingById(id);
    if (!briefing) {
      return NextResponse.json(
        { error: "Briefing not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ briefing });
  } catch (err) {
    console.error("[briefings] GET by ID error:", err);
    return NextResponse.json(
      { error: "Failed to fetch briefing" },
      { status: 500 }
    );
  }
}
