/**
 * Alert Service — CRUD + event-driven alert creation
 *
 * Creates alerts from system events, supports acknowledgment and deduplication.
 */

import { db } from "@/lib/db";
import { alerts } from "@/db/schema";
import { eq, desc, and, sql } from "drizzle-orm";

const DEDUP_TTL_MS = 300_000;

export type AlertSeverity = "CRITICAL" | "WARNING" | "INFO";
export type AlertCategory =
  | "TRADE"
  | "RISK"
  | "DATA"
  | "SYSTEM"
  | "WATCHLIST"
  | "DISCOVER";

/** Create an alert with deduplication */
export async function createAlert(params: {
  severity: AlertSeverity;
  category: AlertCategory;
  title: string;
  message: string;
  symbol?: string;
  actionLabel?: string;
  actionHref?: string;
}): Promise<{ id: number; deduplicated: boolean }> {
  const bucket = Math.floor(Date.now() / DEDUP_TTL_MS);
  const dedupKey = `${params.category}:${params.title}:${params.symbol ?? ""}:${bucket}`;
  try {
    const [alert] = await db
      .insert(alerts)
      .values({
        severity: params.severity,
        category: params.category,
        title: params.title,
        message: params.message,
        symbol: params.symbol,
        actionLabel: params.actionLabel,
        actionHref: params.actionHref,
        dedupKey,
      })
      .onConflictDoNothing({ target: alerts.dedupKey })
      .returning();
    if (!alert) return { id: 0, deduplicated: true };
    return { id: alert.id, deduplicated: false };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") return { id: 0, deduplicated: true };
    throw err;
  }
}

/** Acknowledge an alert */
export async function acknowledgeAlert(alertId: number): Promise<void> {
  await db
    .update(alerts)
    .set({ acknowledged: true, acknowledgedAt: new Date() })
    .where(eq(alerts.id, alertId));
}

/** List alerts with optional filter */
export async function listAlerts(params?: {
  category?: string;
  acknowledged?: boolean;
  limit?: number;
}) {
  let query = db.select().from(alerts).orderBy(desc(alerts.createdAt));

  const conditions = [];
  if (params?.category) {
    conditions.push(eq(alerts.category, params.category));
  }
  if (params?.acknowledged !== undefined) {
    conditions.push(eq(alerts.acknowledged, params.acknowledged));
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as typeof query;
  }

  if (params?.limit) {
    query = query.limit(params.limit) as typeof query;
  }

  return query;
}

/** Get unread alert count */
export async function getUnreadAlertCount(): Promise<number> {
  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(alerts)
    .where(eq(alerts.acknowledged, false));

  return result?.count ?? 0;
}

// ── Event listeners ──

/** Wire up event listeners for automatic alert creation */
export function registerAlertEventListeners() {
  // These are called by the event emitter
  return {
    "order.filled": async (payload: Record<string, unknown>) => {
      await createAlert({
        severity: "INFO",
        category: "TRADE",
        title: "Order Filled",
        message: `${payload.symbol} ${payload.bracketRole ?? "order"} filled: ${payload.filledQty} shares at ${payload.avgFillPrice}`,
        symbol: payload.symbol as string,
        actionLabel: "View Orders",
        actionHref: "/orders",
      });
    },

    "order.rejected": async (payload: Record<string, unknown>) => {
      await createAlert({
        severity: "WARNING",
        category: "TRADE",
        title: "Order Rejected",
        message: `Order for ${payload.symbol} was rejected: ${payload.error}`,
        symbol: payload.symbol as string,
        actionLabel: "View Orders",
        actionHref: "/orders",
      });
    },

    "reconciliation.critical": async (payload: Record<string, unknown>) => {
      await createAlert({
        severity: "CRITICAL",
        category: "SYSTEM",
        title: `Reconciliation: ${payload.type}`,
        message: payload.detail as string,
        symbol: payload.symbol as string,
        actionLabel: "View Health",
        actionHref: "/health",
      });
    },

    "proposal.created": async (payload: Record<string, unknown>) => {
      if (payload.decision === "BLOCK") {
        await createAlert({
          severity: "WARNING",
          category: "RISK",
          title: "Proposal Blocked",
          message: `Trade proposal for ${payload.symbol} blocked by risk gate`,
          symbol: payload.symbol as string,
          actionLabel: "View Proposals",
          actionHref: "/proposals",
        });
      }
    },
  };
}
