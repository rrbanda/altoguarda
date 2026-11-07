/**
 * Track Record Service — pipeline outcome tracking and aggregation
 *
 * Resolves outcomes for pipeline candidates (did the setup hit target,
 * stop out, or expire?) and aggregates into a track record summary.
 */

import { db } from "@/lib/db";
import { discoverCandidates } from "@/db/schema";
import { eq, and, or, isNull, isNotNull, sql, type SQL } from "drizzle-orm";

const EXPIRY_DAYS = 30;

function parsePriceText(text: string | null): number | null {
  if (!text) return null;
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned.includes("-")) {
    const parts = cleaned.split("-").map(Number).filter((n) => !isNaN(n));
    if (parts.length === 2) return (parts[0] + parts[1]) / 2;
    if (parts.length === 1) return parts[0];
    return null;
  }
  const n = Number(cleaned);
  return isNaN(n) ? null : n;
}

function parseStopPrice(text: string | null): number | null {
  if (!text) return null;
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned.includes("-")) {
    const parts = cleaned.split("-").map(Number).filter((n) => !isNaN(n));
    return parts.length > 0 ? Math.min(...parts) : null;
  }
  const n = Number(cleaned);
  return isNaN(n) ? null : n;
}

function parseTargetPrice(text: string | null): number | null {
  if (!text) return null;
  const cleaned = text.replace(/[$,\s]/g, "");
  if (cleaned.includes("-")) {
    const parts = cleaned.split("-").map(Number).filter((n) => !isNaN(n));
    return parts.length > 0 ? Math.max(...parts) : null;
  }
  const n = Number(cleaned);
  return isNaN(n) ? null : n;
}

export async function resolveOutcomes(): Promise<{
  resolved: number;
  errors: number;
}> {
  const candidates = await db
    .select()
    .from(discoverCandidates)
    .where(
      and(
        or(
          eq(discoverCandidates.stage, "ACTIONABLE"),
          eq(discoverCandidates.stage, "EXECUTED")
        ),
        isNull(discoverCandidates.outcome),
        isNotNull(discoverCandidates.planEntry),
        isNotNull(discoverCandidates.planStop),
        isNotNull(discoverCandidates.planTarget)
      )
    );

  if (candidates.length === 0) return { resolved: 0, errors: 0 };

  const { getBroker } = await import("@/lib/broker");
  const broker = getBroker();

  let resolved = 0;
  let errors = 0;

  const symbols = [...new Set(candidates.map((c) => c.symbol))];
  const quotes = new Map<string, number>();

  const batchSize = 20;
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    try {
      const batchQuotes = await broker.getQuotes(batch);
      for (const q of batchQuotes) {
        quotes.set(q.symbol, q.last);
      }
    } catch {
      for (const sym of batch) {
        try {
          const q = await broker.getQuote(sym);
          quotes.set(q.symbol, q.last);
        } catch {
          errors++;
        }
      }
    }
  }

  for (const candidate of candidates) {
    const currentPrice = quotes.get(candidate.symbol);
    if (currentPrice == null) {
      errors++;
      continue;
    }

    const entry = parsePriceText(candidate.planEntry);
    const stop = parseStopPrice(candidate.planStop);
    const target = parseTargetPrice(candidate.planTarget);

    if (entry == null || stop == null || target == null) continue;

    const daysSinceSurface = Math.floor(
      (Date.now() - new Date(candidate.addedAt).getTime()) / 86_400_000
    );

    let outcome: string;
    let note: string;

    if (currentPrice >= target) {
      outcome = "HIT_TARGET";
      note = `Price $${currentPrice.toFixed(2)} reached target $${target.toFixed(2)}`;
    } else if (currentPrice <= stop) {
      outcome = "STOPPED_OUT";
      note = `Price $${currentPrice.toFixed(2)} hit stop $${stop.toFixed(2)}`;
    } else if (daysSinceSurface > EXPIRY_DAYS) {
      outcome = "EXPIRED";
      note = `${daysSinceSurface} days without hitting target or stop`;
    } else {
      continue;
    }

    const risk = entry - stop;
    const pnlPct =
      entry > 0 ? ((currentPrice - entry) / entry) * 100 : 0;
    const rMultiple = risk > 0 ? (currentPrice - entry) / risk : 0;

    try {
      await db
        .update(discoverCandidates)
        .set({
          outcome,
          outcomePrice: currentPrice.toFixed(4),
          outcomePnlPct: pnlPct.toFixed(4),
          outcomeRMultiple: rMultiple.toFixed(4),
          outcomeResolvedAt: new Date(),
          outcomeNote: note,
          updatedAt: new Date(),
        })
        .where(eq(discoverCandidates.id, candidate.id));
      resolved++;
    } catch {
      errors++;
    }
  }

  return { resolved, errors };
}

export interface TrackRecordStats {
  period: string;
  totalSurfaced: number;
  hitTarget: number;
  stoppedOut: number;
  expired: number;
  stillActive: number;
  winRate: number | null;
  avgRMultiple: number | null;
  avgPnlPct: number | null;
  bySetupType: Array<{
    setupType: string;
    count: number;
    hitTarget: number;
    stoppedOut: number;
    winRate: number | null;
    avgR: number | null;
  }>;
}

export async function getTrackRecord(
  period: "30d" | "90d" | "all" = "all"
): Promise<TrackRecordStats> {
  const conditions: SQL[] = [
    isNotNull(discoverCandidates.planEntry),
    isNotNull(discoverCandidates.planStop),
    isNotNull(discoverCandidates.planTarget),
    or(
      eq(discoverCandidates.stage, "ACTIONABLE"),
      eq(discoverCandidates.stage, "EXECUTED"),
      isNotNull(discoverCandidates.outcome)
    )!,
  ];

  if (period === "30d") {
    conditions.push(
      sql`${discoverCandidates.addedAt} >= now() - interval '30 days'`
    );
  } else if (period === "90d") {
    conditions.push(
      sql`${discoverCandidates.addedAt} >= now() - interval '90 days'`
    );
  }

  const rows = await db
    .select({
      outcome: discoverCandidates.outcome,
      setupType: discoverCandidates.setupType,
      outcomeRMultiple: discoverCandidates.outcomeRMultiple,
      outcomePnlPct: discoverCandidates.outcomePnlPct,
    })
    .from(discoverCandidates)
    .where(and(...conditions));

  const hitTarget = rows.filter((r) => r.outcome === "HIT_TARGET").length;
  const stoppedOut = rows.filter((r) => r.outcome === "STOPPED_OUT").length;
  const expired = rows.filter((r) => r.outcome === "EXPIRED").length;
  const stillActive = rows.filter((r) => r.outcome == null).length;
  const resolved = hitTarget + stoppedOut + expired;

  const rValues = rows
    .filter((r) => r.outcomeRMultiple != null)
    .map((r) => parseFloat(r.outcomeRMultiple!));
  const pnlValues = rows
    .filter((r) => r.outcomePnlPct != null)
    .map((r) => parseFloat(r.outcomePnlPct!));

  const setupMap = new Map<
    string,
    { count: number; hitTarget: number; stoppedOut: number; rValues: number[] }
  >();

  for (const row of rows) {
    const st = row.setupType ?? "UNKNOWN";
    const entry = setupMap.get(st) ?? {
      count: 0,
      hitTarget: 0,
      stoppedOut: 0,
      rValues: [],
    };
    entry.count++;
    if (row.outcome === "HIT_TARGET") entry.hitTarget++;
    if (row.outcome === "STOPPED_OUT") entry.stoppedOut++;
    if (row.outcomeRMultiple != null)
      entry.rValues.push(parseFloat(row.outcomeRMultiple));
    setupMap.set(st, entry);
  }

  const bySetupType = [...setupMap.entries()].map(([setupType, data]) => {
    const resolvedCount = data.hitTarget + data.stoppedOut;
    return {
      setupType,
      count: data.count,
      hitTarget: data.hitTarget,
      stoppedOut: data.stoppedOut,
      winRate:
        resolvedCount > 0
          ? Math.round((data.hitTarget / resolvedCount) * 100)
          : null,
      avgR:
        data.rValues.length > 0
          ? Math.round(
              (data.rValues.reduce((a, b) => a + b, 0) / data.rValues.length) *
                100
            ) / 100
          : null,
    };
  });

  return {
    period,
    totalSurfaced: rows.length,
    hitTarget,
    stoppedOut,
    expired,
    stillActive,
    winRate:
      resolved > 0 ? Math.round((hitTarget / resolved) * 100) : null,
    avgRMultiple:
      rValues.length > 0
        ? Math.round(
            (rValues.reduce((a, b) => a + b, 0) / rValues.length) * 100
          ) / 100
        : null,
    avgPnlPct:
      pnlValues.length > 0
        ? Math.round(
            (pnlValues.reduce((a, b) => a + b, 0) / pnlValues.length) * 100
          ) / 100
        : null,
    bySetupType,
  };
}
