/**
 * POST /api/positions/:id/close
 * Submit a market sell order to close a tracked position.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  createOrderRecord,
  submitOrderWithWal,
} from "@/lib/services/order-service";
import { getBroker } from "@/lib/broker";
import { emitEvent } from "@/lib/services/event-emitter";

export async function POST(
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

    const broker = getBroker();
    const account = await broker.getAccount();
    const mode = process.env.TRADING_MODE ?? "PAPER";

    const ts = Date.now().toString(36);
    const clientOrderId = `ar-close-${position.symbol.toLowerCase()}-${ts}`;

    const order = await createOrderRecord({
      clientOrderId,
      proposalId: position.proposalId ?? undefined,
      symbol: position.symbol,
      side: "SELL",
      orderType: "MARKET",
      quantity: position.quantity,
      timeInForce: "DAY",
      broker: broker.broker,
      accountId: account.accountId,
      mode,
      bracketRole: "CLOSE",
    });

    const result = await submitOrderWithWal(
      {
        symbol: position.symbol,
        side: "SELL",
        orderType: "MARKET",
        quantity: position.quantity,
        timeInForce: "DAY",
        clientOrderId,
      },
      order.id
    );

    await emitEvent("position.close_requested", {
      positionId: position.id,
      symbol: position.symbol,
      clientOrderId,
    });

    return NextResponse.json({
      success: result.success,
      clientOrderId,
      error: result.error,
    });
  } catch (err) {
    console.error(`[positions] Close error for ${id}:`, err);
    return NextResponse.json(
      { error: "Failed to close position" },
      { status: 500 }
    );
  }
}
