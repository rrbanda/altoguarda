/**
 * PATCH /api/positions/:id/target
 * Adjust target price — replaces the take-profit order at the broker.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { replaceTargetOrder } from "@/lib/services/order-service";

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

  let body: { targetPrice: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (typeof body.targetPrice !== "number" || body.targetPrice <= 0) {
    return NextResponse.json(
      { error: "targetPrice must be a positive number" },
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
    if (body.targetPrice <= currentStop) {
      return NextResponse.json(
        {
          error: "Target must be above the current stop price",
          currentStop,
          requestedTarget: body.targetPrice,
        },
        { status: 400 }
      );
    }

    // Replace the target order at the broker
    if (position.targetOrderId) {
      const replaceResult = await replaceTargetOrder(
        position.targetOrderId,
        body.targetPrice
      );
      if (!replaceResult.success) {
        return NextResponse.json(
          {
            error: `Broker target replacement failed: ${replaceResult.error}`,
            requestedTarget: body.targetPrice,
          },
          { status: 502 }
        );
      }
    }

    // Update the local position record
    const [updated] = await db
      .update(positions)
      .set({
        targetPrice: body.targetPrice.toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(positions.id, positionId))
      .returning();

    return NextResponse.json({ position: updated });
  } catch (err) {
    console.error(`[positions] Target adjust error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to adjust target" },
      { status: 500 }
    );
  }
}
