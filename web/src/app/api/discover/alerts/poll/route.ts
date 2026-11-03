/**
 * POST /api/discover/alerts/poll — fire Discover Actionable price alerts (Phase D3)
 */

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { pollDiscoverPriceAlerts } from "@/lib/services/discover-alerts";

export async function POST() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const result = await pollDiscoverPriceAlerts();
    return NextResponse.json(result);
  } catch (err) {
    console.error("[discover/alerts/poll]", err);
    return NextResponse.json(
      { error: "Discover alert poll failed" },
      { status: 500 }
    );
  }
}
