/**
 * GET /api/alerts?category=...&acknowledged=false&limit=50
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listAlerts, getUnreadAlertCount } from "@/lib/services/alert-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const category = req.nextUrl.searchParams.get("category") ?? undefined;
  const ackParam = req.nextUrl.searchParams.get("acknowledged");
  const acknowledged = ackParam === "true" ? true : ackParam === "false" ? false : undefined;
  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);

  try {
    const [alertList, unreadCount] = await Promise.all([
      listAlerts({ category, acknowledged, limit }),
      getUnreadAlertCount(),
    ]);

    return NextResponse.json({ alerts: alertList, unreadCount });
  } catch (err) {
    console.error("[alerts] List error:", err);
    return NextResponse.json(
      { error: "Failed to list alerts" },
      { status: 500 }
    );
  }
}
