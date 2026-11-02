/**
 * POST /api/settlement/trigger — manually trigger the full settlement pipeline
 *
 * Runs the same scan as the background job:
 * 1. Find closed positions → create PENDING reflections
 * 2. Fire Hermes to write reflections for PENDING items
 *
 * Returns immediately with counts.
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { runSettlementScan } from "@/lib/services/settlement-service";

export async function POST() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const result = await runSettlementScan();

    return NextResponse.json({
      message: `Settlement scan complete: ${result.reflectionsCreated} reflections created, ${result.agentTriggered} agent calls triggered.`,
      ...result,
    });
  } catch (err) {
    console.error("[settlement/trigger] error:", err);
    return NextResponse.json(
      { error: "Failed to run settlement scan" },
      { status: 500 }
    );
  }
}
