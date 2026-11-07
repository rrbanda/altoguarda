/**
 * Time Stop Checker — enforces max hold days on open positions.
 *
 * Fires WARNING alerts when a position reaches 80% of its timeStopDays,
 * and CRITICAL alerts when it exceeds the limit.
 */

import { db } from "@/lib/db";
import { positions } from "@/db/schema";
import { eq, isNotNull, and } from "drizzle-orm";
import { createAlert } from "./alert-service";

export interface TimeStopAlert {
  positionId: number;
  symbol: string;
  daysHeld: number;
  timeStopDays: number;
  severity: "WARNING" | "CRITICAL";
}

export async function checkTimeStops(): Promise<TimeStopAlert[]> {
  const openPositions = await db
    .select()
    .from(positions)
    .where(
      and(eq(positions.status, "OPEN"), isNotNull(positions.timeStopDays))
    );

  const alerts: TimeStopAlert[] = [];
  const today = new Date();

  for (const pos of openPositions) {
    if (!pos.timeStopDays || pos.timeStopDays <= 0) continue;

    const entryDate = new Date(pos.entryDate);
    const daysHeld = Math.floor(
      (today.getTime() - entryDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const warningThreshold = Math.floor(pos.timeStopDays * 0.8);

    if (daysHeld >= pos.timeStopDays) {
      alerts.push({
        positionId: pos.id,
        symbol: pos.symbol,
        daysHeld,
        timeStopDays: pos.timeStopDays,
        severity: "CRITICAL",
      });
      await createAlert({
        severity: "CRITICAL",
        category: "TRADE",
        title: `Time stop exceeded: ${pos.symbol}`,
        message: `Position held ${daysHeld} days, max ${pos.timeStopDays}. Review for exit.`,
        symbol: pos.symbol,
        actionLabel: "Close Position",
        actionHref: `/positions?highlight=${pos.id}`,
      });
    } else if (daysHeld >= warningThreshold) {
      alerts.push({
        positionId: pos.id,
        symbol: pos.symbol,
        daysHeld,
        timeStopDays: pos.timeStopDays,
        severity: "WARNING",
      });
      await createAlert({
        severity: "WARNING",
        category: "TRADE",
        title: `Time stop approaching: ${pos.symbol}`,
        message: `Position held ${daysHeld}/${pos.timeStopDays} days. Plan exit strategy.`,
        symbol: pos.symbol,
        actionLabel: "Review Position",
        actionHref: `/positions?highlight=${pos.id}`,
      });
    }
  }

  return alerts;
}
