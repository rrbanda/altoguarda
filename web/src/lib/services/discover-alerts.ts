/**
 * Discover Phase D3 — poll Actionable candidates with active alerts.
 */

import { eq, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { discoverCandidates, alerts } from "@/db/schema";
import { getBroker } from "@/lib/broker";
import { createAlert } from "@/lib/services/alert-service";

export interface DiscoverAlertPollResult {
  checked: number;
  fired: number;
  symbols: string[];
}

export async function pollDiscoverPriceAlerts(): Promise<DiscoverAlertPollResult> {
  const rows = await db
    .select()
    .from(discoverCandidates)
    .where(
      and(
        eq(discoverCandidates.stage, "ACTIONABLE"),
        eq(discoverCandidates.alertActive, true)
      )
    );

  if (rows.length === 0) {
    return { checked: 0, fired: 0, symbols: [] };
  }

  const broker = getBroker();
  const fired: string[] = [];

  for (const c of rows) {
    if (!c.alertPrice) continue;
    const alertPx = parseFloat(c.alertPrice);
    if (!Number.isFinite(alertPx)) continue;

    let last: number | null = null;
    try {
      if (broker.getQuote) {
        const q = await broker.getQuote(c.symbol);
        last = q.last;
      }
    } catch {
      continue;
    }
    if (last == null || !Number.isFinite(last)) continue;

    // Long bias: fire when price reaches/exceeds alert (buy-point proximity)
    if (last < alertPx * 0.995) continue;

    // Dedupe: skip if unacked Discover alert already exists for symbol today
    const existing = await db
      .select({ id: alerts.id })
      .from(alerts)
      .where(
        and(
          eq(alerts.symbol, c.symbol),
          eq(alerts.category, "DISCOVER"),
          eq(alerts.acknowledged, false)
        )
      )
      .limit(1);
    if (existing.length > 0) continue;

    await createAlert({
      severity: "WARNING",
      category: "DISCOVER",
      title: `${c.symbol} near Discover entry`,
      message: `${c.symbol} traded $${last.toFixed(2)} vs alert $${alertPx.toFixed(2)} (Actionable). Review plan before any order.`,
      symbol: c.symbol,
      actionLabel: "Open Discover",
      actionHref: "/discover",
    });
    fired.push(c.symbol);
  }

  return { checked: rows.length, fired: fired.length, symbols: fired };
}
