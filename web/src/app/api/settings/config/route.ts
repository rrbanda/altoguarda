/**
 * GET /api/settings/config — latest strategy config
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getLatestConfig, listConfigVersions } from "@/lib/services/config-reader";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const [current, history] = await Promise.all([
      getLatestConfig(),
      listConfigVersions(),
    ]);

    return NextResponse.json({ current, history });
  } catch (err) {
    console.error("[settings] Config error:", err);
    return NextResponse.json(
      { error: "Failed to fetch config" },
      { status: 500 }
    );
  }
}
