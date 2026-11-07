import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { computeAlphaStats } from "@/lib/services/performance-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const stats = await computeAlphaStats();
    return NextResponse.json(stats);
  } catch (err) {
    console.error("[performance] Alpha stats error:", err);
    return NextResponse.json(
      { error: "Failed to compute alpha stats" },
      { status: 500 }
    );
  }
}
