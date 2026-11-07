/**
 * Watchlist Service — CRUD + price alert evaluation + status transitions
 *
 * Status flow: MONITORING → APPROACHING (< 5%) → IN_ZONE (< 2%) → TRIGGERED
 */

import { db } from "@/lib/db";
import { watchlist } from "@/db/schema";
import { eq, desc, and, ne } from "drizzle-orm";
import { getQuoteService } from "./quote-service";
import { createAlert } from "./alert-service";

export type WatchlistStatus =
  | "MONITORING"
  | "APPROACHING"
  | "IN_ZONE"
  | "TRIGGERED"
  | "EXPIRED"
  | "REMOVED";

export type WatchlistSource = "AGENT_SCAN" | "MANUAL";

/** Add a symbol to watchlist */
export async function addToWatchlist(params: {
  symbol: string;
  companyName?: string;
  setupType?: string;
  buyPoint?: number;
  alertPrice?: number;
  notes?: string;
  expiresAt?: Date;
  source?: WatchlistSource;
  discoverCandidateId?: number;
}) {
  const source = params.source ?? "MANUAL";
  const [item] = await db
    .insert(watchlist)
    .values({
      symbol: params.symbol.toUpperCase(),
      companyName: params.companyName,
      setupType: params.setupType,
      buyPoint: params.buyPoint?.toFixed(4),
      alertPrice: params.alertPrice?.toFixed(4),
      notes: params.notes,
      expiresAt: params.expiresAt,
      status: "MONITORING",
      source,
      discoverCandidateId: params.discoverCandidateId,
    })
    .onConflictDoUpdate({
      target: watchlist.symbol,
      set: {
        companyName: params.companyName,
        setupType: params.setupType,
        buyPoint: params.buyPoint?.toFixed(4),
        alertPrice: params.alertPrice?.toFixed(4),
        notes: params.notes,
        status: "MONITORING",
        source,
        discoverCandidateId: params.discoverCandidateId,
      },
    })
    .returning();

  return item;
}

/** Bridge a discover candidate into the watchlist (returns null if no pivot price) */
export async function bridgeDiscoverToWatchlist(candidate: {
  id: number;
  symbol: string;
  companyName?: string | null;
  setupType?: string | null;
  pivotPrice?: string | null;
  alertPrice?: string | null;
  explanation?: string | null;
}) {
  const pivotPrice = candidate.pivotPrice ? parseFloat(candidate.pivotPrice) : null;
  if (!pivotPrice || !Number.isFinite(pivotPrice)) return null;

  const alertPrice = candidate.alertPrice ? parseFloat(candidate.alertPrice) : null;

  return addToWatchlist({
    symbol: candidate.symbol,
    companyName: candidate.companyName ?? undefined,
    setupType: candidate.setupType ?? undefined,
    buyPoint: pivotPrice,
    alertPrice: alertPrice && Number.isFinite(alertPrice) ? alertPrice : pivotPrice,
    notes: candidate.explanation
      ? `[Agent] ${candidate.explanation.slice(0, 200)}`
      : "Auto-added from discover pipeline",
    source: "AGENT_SCAN",
    discoverCandidateId: candidate.id,
  });
}

/** Expire watchlist entries linked to a discover candidate */
export async function expireWatchlistForCandidate(candidateId: number): Promise<void> {
  await db
    .update(watchlist)
    .set({ status: "EXPIRED" })
    .where(eq(watchlist.discoverCandidateId, candidateId));
}

/** Update watchlist item */
export async function updateWatchlistItem(
  id: number,
  updates: Partial<{
    buyPoint: number;
    alertPrice: number;
    notes: string;
    status: WatchlistStatus;
  }>
) {
  const payload: Record<string, unknown> = {};
  if (updates.buyPoint !== undefined) payload.buyPoint = updates.buyPoint.toFixed(4);
  if (updates.alertPrice !== undefined) payload.alertPrice = updates.alertPrice.toFixed(4);
  if (updates.notes !== undefined) payload.notes = updates.notes;
  if (updates.status !== undefined) payload.status = updates.status;

  const [item] = await db
    .update(watchlist)
    .set(payload)
    .where(eq(watchlist.id, id))
    .returning();

  return item;
}

/** Remove from watchlist */
export async function removeFromWatchlist(id: number): Promise<void> {
  await db
    .update(watchlist)
    .set({ status: "REMOVED" })
    .where(eq(watchlist.id, id));
}

/** List active watchlist items */
export async function listWatchlist() {
  return db
    .select()
    .from(watchlist)
    .where(
      and(
        ne(watchlist.status, "REMOVED"),
        ne(watchlist.status, "EXPIRED")
      )
    )
    .orderBy(desc(watchlist.addedAt));
}

/** Evaluate all watchlist items against current quotes */
export async function evaluateWatchlistAlerts(): Promise<number> {
  const items = await listWatchlist();
  if (items.length === 0) return 0;

  const symbols = items.map((i) => i.symbol);
  const quoteService = getQuoteService();
  const quotes = await quoteService.getQuotes(symbols);
  const quoteMap = new Map(quotes.map((q) => [q.symbol, q]));

  let alertsCreated = 0;

  for (const item of items) {
    const quote = quoteMap.get(item.symbol);
    if (!quote) continue;

    const buyPoint = item.buyPoint ? parseFloat(item.buyPoint) : null;
    const alertPrice = item.alertPrice ? parseFloat(item.alertPrice) : null;
    const triggerPrice = alertPrice ?? buyPoint;

    if (!triggerPrice) continue;

    // Update current price and distance
    const distancePct =
      ((triggerPrice - quote.last) / triggerPrice) * 100;

    // Determine new status
    let newStatus: WatchlistStatus = item.status as WatchlistStatus;
    if (distancePct <= 0) {
      newStatus = "TRIGGERED";
    } else if (distancePct <= 2) {
      newStatus = "IN_ZONE";
    } else if (distancePct <= 5) {
      newStatus = "APPROACHING";
    } else {
      newStatus = "MONITORING";
    }

    // Update DB
    await db
      .update(watchlist)
      .set({
        currentPrice: quote.last.toFixed(4),
        distancePct: distancePct.toFixed(2),
        status: newStatus,
      })
      .where(eq(watchlist.id, item.id));

    // Fire alert on status transitions
    if (newStatus !== item.status) {
      if (newStatus === "TRIGGERED") {
        await createAlert({
          severity: "WARNING",
          category: "WATCHLIST",
          title: `${item.symbol} Triggered`,
          message: `${item.symbol} reached buy point $${triggerPrice.toFixed(2)} (last: $${quote.last.toFixed(2)})`,
          symbol: item.symbol,
          actionLabel: "View Watchlist",
          actionHref: "/watchlist",
        });
        alertsCreated++;
      } else if (newStatus === "IN_ZONE" && item.status !== "TRIGGERED") {
        await createAlert({
          severity: "INFO",
          category: "WATCHLIST",
          title: `${item.symbol} In Zone`,
          message: `${item.symbol} is within 2% of buy point $${triggerPrice.toFixed(2)} (last: $${quote.last.toFixed(2)})`,
          symbol: item.symbol,
          actionLabel: "View Watchlist",
          actionHref: "/watchlist",
        });
        alertsCreated++;
      }
    }
  }

  return alertsCreated;
}
