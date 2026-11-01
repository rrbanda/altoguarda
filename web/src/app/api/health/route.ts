/**
 * GET /api/health — aggregated health status (no auth required for monitoring)
 *
 * Also lazily initializes background jobs on first request.
 */

import { NextResponse } from "next/server";
import {
  checkAllServices,
  getOverallStatus,
} from "@/lib/services/health-service";
import { initBackgroundJobs } from "@/lib/services/background-jobs";

export async function GET() {
  // Lazily start background jobs (idempotent — only runs once)
  initBackgroundJobs();
  try {
    const services = await checkAllServices();
    const overall = getOverallStatus(services);

    return NextResponse.json({
      status: overall,
      services,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "DOWN",
        services: [],
        timestamp: new Date().toISOString(),
        error: err instanceof Error ? err.message : "Health check failed",
      },
      { status: 500 }
    );
  }
}
