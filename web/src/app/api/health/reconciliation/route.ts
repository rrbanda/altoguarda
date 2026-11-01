/**
 * GET /api/health/reconciliation — latest reconciliation result + history
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getLatestReconciliation,
  getReconciliationHistory,
} from "@/lib/services/reconciliation";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const [latest, history] = await Promise.all([
      getLatestReconciliation(),
      getReconciliationHistory(10),
    ]);

    return NextResponse.json({ latest, history });
  } catch (err) {
    console.error("[health] Reconciliation error:", err);
    return NextResponse.json(
      { error: "Failed to fetch reconciliation data" },
      { status: 500 }
    );
  }
}
