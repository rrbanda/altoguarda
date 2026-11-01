/**
 * Audit Service — immutable hash chain for all significant events
 *
 * Every order, approval, fill, stop trail, reconciliation → audit record.
 * Hash chain: each event's hash includes the previous event's hash.
 */

import { db } from "@/lib/db";
import { auditEvents } from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { createHash } from "crypto";

/** Record an audit event */
export async function recordAuditEvent(params: {
  eventType: string;
  payload: Record<string, unknown>;
  source: string;
}): Promise<void> {
  // Get previous hash for chain
  const [prev] = await db
    .select({ eventHash: auditEvents.eventHash })
    .from(auditEvents)
    .orderBy(desc(auditEvents.id))
    .limit(1);

  const prevHash = prev?.eventHash ?? "genesis";

  // Compute event hash
  const eventHash = createHash("sha256")
    .update(
      JSON.stringify({
        prevHash,
        eventType: params.eventType,
        payload: params.payload,
        source: params.source,
        timestamp: new Date().toISOString(),
      })
    )
    .digest("hex");

  await db.insert(auditEvents).values({
    eventType: params.eventType,
    payload: params.payload,
    prevHash,
    eventHash,
    source: params.source,
  });
}

/** Query audit trail */
export async function queryAuditTrail(params?: {
  eventType?: string;
  limit?: number;
  offset?: number;
}) {
  let query = db
    .select()
    .from(auditEvents)
    .orderBy(desc(auditEvents.timestamp));

  if (params?.eventType) {
    query = query.where(
      sql`${auditEvents.eventType} = ${params.eventType}`
    ) as typeof query;
  }

  if (params?.limit) query = query.limit(params.limit) as typeof query;
  if (params?.offset) query = query.offset(params.offset) as typeof query;

  return query;
}

/** Verify hash chain integrity */
export async function verifyHashChain(limit = 100): Promise<{
  valid: boolean;
  checked: number;
  brokenAt?: number;
}> {
  const events = await db
    .select()
    .from(auditEvents)
    .orderBy(auditEvents.id)
    .limit(limit);

  for (let i = 1; i < events.length; i++) {
    if (events[i].prevHash !== events[i - 1].eventHash) {
      return { valid: false, checked: i, brokenAt: events[i].id };
    }
  }

  return { valid: true, checked: events.length };
}
