/**
 * PATCH  /api/watchlist/:id — update watchlist item
 * DELETE /api/watchlist/:id — remove from watchlist
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  updateWatchlistItem,
  removeFromWatchlist,
} from "@/lib/services/watchlist-service";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const itemId = parseInt(id, 10);

  if (isNaN(itemId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const item = await updateWatchlistItem(itemId, {
      buyPoint: body.buyPoint ? parseFloat(body.buyPoint) : undefined,
      alertPrice: body.alertPrice ? parseFloat(body.alertPrice) : undefined,
      notes: body.notes,
      status: body.status,
    });

    return NextResponse.json(item);
  } catch (err) {
    console.error(`[watchlist] Update error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to update watchlist item" },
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
  const itemId = parseInt(id, 10);

  if (isNaN(itemId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  try {
    await removeFromWatchlist(itemId);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(`[watchlist] Remove error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to remove from watchlist" },
      { status: 500 }
    );
  }
}
