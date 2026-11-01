/**
 * Order State Machine
 *
 * Valid transitions per implementation-architecture.md §3:
 *   PENDING_NEW → SUBMITTED → FILLED | PARTIALLY_FILLED | CANCELLED | REJECTED
 *   PARTIALLY_FILLED → FILLED | CANCELLED
 *   PENDING_NEW → FAILED
 *   SUBMITTED → UNKNOWN (timeout) → SUBMITTED | FILLED | CANCELLED (after reconcile)
 *
 * Enforces optimistic locking via version column.
 */

import { db } from "@/lib/db";
import { orders } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export type OrderStatus =
  | "PENDING_NEW"
  | "SUBMITTED"
  | "FILLED"
  | "PARTIALLY_FILLED"
  | "CANCELLED"
  | "REJECTED"
  | "FAILED"
  | "UNKNOWN";

const VALID_TRANSITIONS: Record<string, OrderStatus[]> = {
  PENDING_NEW: ["SUBMITTED", "FAILED", "CANCELLED"],
  SUBMITTED: ["FILLED", "PARTIALLY_FILLED", "CANCELLED", "REJECTED", "UNKNOWN"],
  PARTIALLY_FILLED: ["FILLED", "CANCELLED"],
  UNKNOWN: ["SUBMITTED", "FILLED", "CANCELLED", "REJECTED"],
};

export function canTransition(
  from: string,
  to: OrderStatus
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Transition an order to a new status with optimistic locking.
 * Returns true if successful, false if version conflict.
 */
export async function transitionOrder(
  clientOrderId: string,
  toStatus: OrderStatus,
  updates: Partial<{
    brokerOrderId: string;
    filledQty: number;
    avgFillPrice: string;
    filledAt: Date;
  }> = {},
  expectedVersion?: number
): Promise<{ success: boolean; error?: string }> {
  return db.transaction(async (tx) => {
    // Fetch current state
    const [current] = await tx
      .select()
      .from(orders)
      .where(eq(orders.clientOrderId, clientOrderId))
      .limit(1);

    if (!current) {
      return { success: false, error: `Order ${clientOrderId} not found` };
    }

    // Check version if provided
    if (expectedVersion !== undefined && current.version !== expectedVersion) {
      return {
        success: false,
        error: `Version conflict: expected ${expectedVersion}, got ${current.version}`,
      };
    }

    // Validate transition
    if (!canTransition(current.status, toStatus)) {
      return {
        success: false,
        error: `Invalid transition: ${current.status} → ${toStatus}`,
      };
    }

    // Apply transition
    const updatePayload: Record<string, unknown> = {
      status: toStatus,
      version: current.version + 1,
      updatedAt: new Date(),
    };

    if (updates.brokerOrderId) {
      updatePayload.brokerOrderId = updates.brokerOrderId;
    }
    if (updates.filledQty !== undefined) {
      updatePayload.filledQty = updates.filledQty;
    }
    if (updates.avgFillPrice !== undefined) {
      updatePayload.avgFillPrice = updates.avgFillPrice;
    }
    if (updates.filledAt) {
      updatePayload.filledAt = updates.filledAt;
    }

    const result = await tx
      .update(orders)
      .set(updatePayload)
      .where(
        and(
          eq(orders.clientOrderId, clientOrderId),
          eq(orders.version, current.version)
        )
      );

    // Check if row was updated (optimistic lock succeeded)
    if (result.rowCount === 0) {
      return { success: false, error: "Concurrent modification detected" };
    }

    return { success: true };
  });
}
