/**
 * GET /api/discover/funnel — pipeline funnel + setup stats (Phase E)
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { computeDiscoverFunnel } from "@/lib/services/discover-funnel";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const funnel = await computeDiscoverFunnel();
    return NextResponse.json(funnel);
  } catch (err) {
    console.error("[discover/funnel]", err);
    return NextResponse.json(
      { error: "Failed to compute Discover funnel" },
      { status: 500 }
    );
  }
}
