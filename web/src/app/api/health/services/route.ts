/**
 * GET /api/health/services — detailed service checks (auth required)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  checkAllServices,
  getDataFreshness,
  getCronStatuses,
} from "@/lib/services/health-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const [services, freshness, crons] = await Promise.all([
      checkAllServices(),
      getDataFreshness(),
      getCronStatuses(),
    ]);

    return NextResponse.json({ services, freshness, crons });
  } catch (err) {
    console.error("[health] Services check error:", err);
    return NextResponse.json(
      { error: "Failed to check services" },
      { status: 500 }
    );
  }
}
