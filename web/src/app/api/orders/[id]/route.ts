/**
 * GET    /api/orders/:id   — order detail with bracket children
 * DELETE /api/orders/:id   — cancel order
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  getOrderByClientId,
  getBracketChildren,
  cancelOrder,
} from "@/lib/services/order-service";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    const order = await getOrderByClientId(id);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // If this is an entry order, fetch bracket children
    let children = null;
    if (order.bracketRole === "ENTRY") {
      children = await getBracketChildren(order.id);
    }

    return NextResponse.json({ order, children });
  } catch (err) {
    console.error(`[orders] Detail error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to fetch order" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;

  try {
    const result = await cancelOrder(id);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(`[orders] Cancel error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to cancel order" },
      { status: 500 }
    );
  }
}
