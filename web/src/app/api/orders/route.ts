/**
 * GET  /api/orders?status=...&symbol=...&limit=50
 * List orders with optional filters
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { listOrders } from "@/lib/services/order-service";

export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const status = req.nextUrl.searchParams.get("status") ?? undefined;
  const symbol = req.nextUrl.searchParams.get("symbol") ?? undefined;
  const limit = parseInt(req.nextUrl.searchParams.get("limit") ?? "100", 10);

  try {
    const result = await listOrders({ status, symbol, limit });
    return NextResponse.json({ orders: result });
  } catch (err) {
    console.error("[orders] List error:", err);
    return NextResponse.json(
      { error: "Failed to list orders" },
      { status: 500 }
    );
  }
}
