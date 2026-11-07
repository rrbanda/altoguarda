/**
 * POST /api/risk/snapshot — force-capture a risk snapshot
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { captureRiskSnapshot } from "@/lib/services/risk-snapshot";

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const result = await captureRiskSnapshot();
    return NextResponse.json({
      success: true,
      snapshot: result,
    });
  } catch (err) {
    console.error("[risk/snapshot] Error:", err);
    return NextResponse.json(
      { error: "Failed to capture snapshot" },
      { status: 500 }
    );
  }
}
