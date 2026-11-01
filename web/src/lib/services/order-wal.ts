/**
 * Write-Ahead Log for order operations
 *
 * Per implementation-architecture.md §2:
 * 1. Write intent to WAL before broker call
 * 2. Write broker response after broker call
 * 3. On startup, replay unreconciled entries
 */

import { db } from "@/lib/db";
import { orderWal } from "@/db/schema";
import { eq, and, isNull } from "drizzle-orm";

export type WalIntent = "SUBMIT" | "CANCEL" | "REPLACE";

/** Write intent before broker call */
export async function writeWalIntent(
  clientOrderId: string,
  intent: WalIntent,
  payload: Record<string, unknown>
): Promise<number> {
  const [entry] = await db
    .insert(orderWal)
    .values({
      clientOrderId,
      intent,
      payload,
    })
    .returning({ walId: orderWal.walId });

  return entry.walId;
}

/** Write broker response after broker call */
export async function writeWalResponse(
  walId: number,
  brokerResponse: Record<string, unknown>
): Promise<void> {
  await db
    .update(orderWal)
    .set({
      brokerResponse,
      respondedAt: new Date(),
    })
    .where(eq(orderWal.walId, walId));
}

/** Mark WAL entry as reconciled */
export async function reconcileWalEntry(walId: number): Promise<void> {
  await db
    .update(orderWal)
    .set({
      reconciled: true,
      reconciledAt: new Date(),
    })
    .where(eq(orderWal.walId, walId));
}

/** Get unreconciled WAL entries (for startup replay) */
export async function getUnreconciledEntries() {
  return db
    .select()
    .from(orderWal)
    .where(
      and(
        eq(orderWal.reconciled, false),
        // Only entries that got a response but weren't reconciled
        // OR entries that never got a response (crash before broker replied)
      )
    )
    .orderBy(orderWal.writtenAt);
}

/** Get entries that never got a broker response (crash during broker call) */
export async function getOrphanedEntries() {
  return db
    .select()
    .from(orderWal)
    .where(
      and(eq(orderWal.reconciled, false), isNull(orderWal.respondedAt))
    )
    .orderBy(orderWal.writtenAt);
}
