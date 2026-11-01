/**
 * GET  /api/alerts?category=...&acknowledged=false&limit=50
 * POST /api/alerts — agent writes a new alert
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  listAlerts,
  getUnreadAlertCount,
  createAlert,
  type AlertSeverity,
  type AlertCategory,
} from "@/lib/services/alert-service";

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

const VALID_SEVERITIES: AlertSeverity[] = ["CRITICAL", "WARNING", "INFO"];
const VALID_CATEGORIES: AlertCategory[] = [
  "TRADE",
  "RISK",
  "DATA",
  "SYSTEM",
  "WATCHLIST",
];

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const { severity, category, title, message, symbol, actionLabel, actionHref } = body;

    if (!severity || !VALID_SEVERITIES.includes(severity)) {
      return NextResponse.json(
        { error: `severity is required (${VALID_SEVERITIES.join(", ")})` },
        { status: 400 }
      );
    }

    if (!category || !VALID_CATEGORIES.includes(category)) {
      return NextResponse.json(
        { error: `category is required (${VALID_CATEGORIES.join(", ")})` },
        { status: 400 }
      );
    }

    if (!title || typeof title !== "string") {
      return NextResponse.json(
        { error: "title is required (string)" },
        { status: 400 }
      );
    }

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "message is required (string)" },
        { status: 400 }
      );
    }

    const result = await createAlert({
      severity,
      category,
      title,
      message,
      symbol: symbol ?? undefined,
      actionLabel: actionLabel ?? undefined,
      actionHref: actionHref ?? undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("[alerts] POST error:", err);
    return NextResponse.json(
      { error: "Failed to create alert" },
      { status: 500 }
    );
  }
}
