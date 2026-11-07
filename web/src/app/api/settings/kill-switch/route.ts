/**
 * POST /api/settings/kill-switch — activate emergency kill switch
 *
 * Cancels all entry orders, preserves protective stops, blocks new proposals.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { activateKillSwitch, isTradingAllowed, openTradingGate } from "@/lib/services/trading-gate";
import { getBroker } from "@/lib/broker";
import { db } from "@/lib/db";
import { orders } from "@/db/schema";
import { and, eq, ne, inArray } from "drizzle-orm";
import { emitEvent } from "@/lib/services/event-emitter";
import { logRiskEvent } from "@/lib/services/risk-events";

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action ?? "activate";

    if (action === "deactivate") {
      const opened = await openTradingGate();
      if (!opened.opened) {
        return NextResponse.json(
          { success: false, error: opened.reason },
          { status: 409 }
        );
      }
      return NextResponse.json({
        success: true,
        message: "Kill switch deactivated. Trading gate reopened.",
      });
    }

    // Activate kill switch
    await activateKillSwitch();

    // Cancel all ENTRY orders (preserve STOP_LOSS and TAKE_PROFIT)
    const entryOrders = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.bracketRole, "ENTRY"),
          inArray(orders.status, ["PENDING_NEW", "SUBMITTED"])
        )
      );

    let cancelled = 0;
    const broker = getBroker();
    for (const order of entryOrders) {
      if (order.brokerOrderId) {
        try {
          const result = await broker.cancelOrder(order.brokerOrderId);
          if (result.success) cancelled++;
        } catch {
          // Best effort
        }
      }
    }

    // If liquidate_all is requested, close all positions too
    let liquidated = 0;
    if (body.liquidate_all === true && broker.closeAllPositions) {
      const closeResults = await broker.closeAllPositions(true);
      liquidated = closeResults.filter((r) => r.success).length;
    }

    await emitEvent("kill_switch.activated", {
      entriesCancelled: cancelled,
      positionsLiquidated: liquidated,
      timestamp: new Date().toISOString(),
    });

    await logRiskEvent(
      "KILL_SWITCH",
      { action: "activated", entriesCancelled: cancelled, positionsLiquidated: liquidated },
      { severity: "CRITICAL" }
    );

    return NextResponse.json({
      success: true,
      message: `Kill switch activated. ${cancelled} entry orders cancelled.${liquidated > 0 ? ` ${liquidated} positions liquidated.` : " Protective stops preserved."}`,
      entriesCancelled: cancelled,
      positionsLiquidated: liquidated,
    });
  } catch (err) {
    console.error("[kill-switch] Error:", err);
    return NextResponse.json(
      { error: "Kill switch activation failed" },
      { status: 500 }
    );
  }
}

/** GET /api/settings/kill-switch — check current status */
export async function GET(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const gate = await isTradingAllowed();
  return NextResponse.json({
    active: !gate.allowed,
    reason: gate.reason,
  });
}
