/**
 * PATCH /api/positions/:id/stop
 * Adjust stop price — tightening only (loosening is blocked per spec).
 * Replaces the broker stop-loss order to keep DB and broker in sync.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { replaceStopOrder } from "@/lib/services/order-service";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { error } = await requireAuth();
  if (error) return error;

  const { id } = await params;
  const positionId = parseInt(id, 10);
  if (Number.isNaN(positionId)) {
    return NextResponse.json({ error: "Invalid position ID" }, { status: 400 });
  }

  let body: { stopPrice: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof body.stopPrice !== "number" || body.stopPrice <= 0) {
    return NextResponse.json(
      { error: "stopPrice must be a positive number" },
      { status: 400 }
    );
  }

  try {
    const [position] = await db
      .select()
      .from(positions)
      .where(eq(positions.id, positionId))
      .limit(1);

    if (!position) {
      return NextResponse.json({ error: "Position not found" }, { status: 404 });
    }
    if (position.status !== "OPEN") {
      return NextResponse.json(
        { error: `Position is ${position.status}, not OPEN` },
        { status: 400 }
      );
    }

    const currentStop = parseFloat(position.currentStop);

    // Tightening only: for long positions stop must go UP, never down
    if (body.stopPrice < currentStop) {
      return NextResponse.json(
        {
          error: "Stop loosening is blocked. New stop must be >= current stop.",
          currentStop,
          requestedStop: body.stopPrice,
        },
        { status: 400 }
      );
    }

    if (body.stopPrice === currentStop) {
      return NextResponse.json(
        { error: "New stop is the same as current stop" },
        { status: 400 }
      );
    }

    // Replace the stop order at the broker
    if (position.stopOrderId) {
      const replaceResult = await replaceStopOrder(
        position.stopOrderId,
        body.stopPrice
      );
      if (!replaceResult.success) {
        return NextResponse.json(
          {
            error: `Broker stop replacement failed: ${replaceResult.error}`,
            currentStop,
            requestedStop: body.stopPrice,
          },
          { status: 502 }
        );
      }
    }

    // Update the local position record
    const [updated] = await db
      .update(positions)
      .set({
        currentStop: body.stopPrice.toFixed(4),
        stopMethod: "TRAILING",
        updatedAt: new Date(),
      })
      .where(eq(positions.id, positionId))
      .returning();

    return NextResponse.json({ position: updated });
  } catch (err) {
    console.error(`[positions] Stop adjust error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to adjust stop" },
      { status: 500 }
    );
  }
}
