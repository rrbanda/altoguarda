/**
 * POST /api/alerts/:id/acknowledge
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { acknowledgeAlert } from "@/lib/services/alert-service";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const alertId = parseInt(id, 10);

  if (isNaN(alertId)) {
    return NextResponse.json({ error: "Invalid alert ID" }, { status: 400 });
  }

  try {
    await acknowledgeAlert(alertId);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(`[alerts] Acknowledge error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to acknowledge alert" },
      { status: 500 }
    );
  }
}
