/**
 * Risk Events — persist risk-relevant events for the event log
 *
 * Events: GATE_ALLOW, GATE_BLOCK, BREAKER_WARNING, BREAKER_TRIGGERED,
 *         REGIME_CHANGE, STOP_ADJUSTED, KILL_SWITCH
 */

import { db } from "@/lib/db";
import { riskEvents } from "@/db/schema";
import { desc, eq, and, gte, sql } from "drizzle-orm";

export type RiskEventType =
  | "GATE_ALLOW"
  | "GATE_BLOCK"
  | "BREAKER_WARNING"
  | "BREAKER_TRIGGERED"
  | "REGIME_CHANGE"
  | "STOP_ADJUSTED"
  | "KILL_SWITCH";

export type RiskSeverity = "INFO" | "WARNING" | "CRITICAL";

export async function logRiskEvent(
  eventType: RiskEventType,
  details: Record<string, unknown>,
  opts?: { symbol?: string; severity?: RiskSeverity }
): Promise<void> {
  try {
    await db.insert(riskEvents).values({
      eventType,
      symbol: opts?.symbol ?? null,
      details,
      severity: opts?.severity ?? "INFO",
    });
  } catch (err) {
    console.error("[risk-events] Failed to log event:", err);
  }
}

export async function listRiskEvents(opts?: {
  limit?: number;
  offset?: number;
  type?: string;
  since?: Date;
}): Promise<Array<typeof riskEvents.$inferSelect>> {
  const limit = opts?.limit ?? 50;
  const offset = opts?.offset ?? 0;

  const conditions = [];
  if (opts?.type) conditions.push(eq(riskEvents.eventType, opts.type));
  if (opts?.since) conditions.push(gte(riskEvents.createdAt, opts.since));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  return db
    .select()
    .from(riskEvents)
    .where(where)
    .orderBy(desc(riskEvents.createdAt))
    .limit(limit)
    .offset(offset);
}

export async function countRiskEvents(opts?: {
  type?: string;
  since?: Date;
}): Promise<number> {
  const conditions = [];
  if (opts?.type) conditions.push(eq(riskEvents.eventType, opts.type));
  if (opts?.since) conditions.push(gte(riskEvents.createdAt, opts.since));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(riskEvents)
    .where(where);
  return result[0]?.count ?? 0;
}
