/**
 * Singleton decision row. PostgreSQL is the authority for the gate,
 * equity peak, regime snapshot, and reconciliation verdict.
 */

import { db } from "@/lib/db";
import { jobHeartbeats, riskSnapshots, tradingControls } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import type { GateSource, GateStatus } from "@/lib/trading/decision-rules";

export interface ControlsRow {
  gateStatus: GateStatus;
  gateReason: string | null;
  gateSource: GateSource;
  peakEquity: number | null;
  regime: string | null;
  regimeAsOf: Date | null;
  regimePayload: unknown;
  lastReconciliationAt: Date | null;
  lastReconciliationClean: boolean | null;
  quotesAsOf: Date | null;
  positionsAsOf: Date | null;
  ordersAsOf: Date | null;
}

function num(value: string | null | undefined): number | null {
  if (value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asGateStatus(value: string): GateStatus {
  return value === "OPEN" ? "OPEN" : "CLOSED";
}

function asGateSource(value: string): GateSource {
  if (value === "KILL_SWITCH" || value === "RECONCILIATION") return value;
  return "STARTUP";
}

const CLOSED_DEFAULT: ControlsRow = {
  gateStatus: "CLOSED",
  gateReason: "Awaiting a clean reconciliation",
  gateSource: "STARTUP",
  peakEquity: null,
  regime: null,
  regimeAsOf: null,
  regimePayload: null,
  lastReconciliationAt: null,
  lastReconciliationClean: null,
  quotesAsOf: null,
  positionsAsOf: null,
  ordersAsOf: null,
};

let tableExists = true;

async function ensureRow(): Promise<void> {
  if (!tableExists) return;
  try {
    await db
      .insert(tradingControls)
      .values({
        id: 1,
        gateStatus: "CLOSED",
        gateReason: "Awaiting a clean reconciliation",
        gateSource: "STARTUP",
      })
      .onConflictDoNothing();
  } catch (err: unknown) {
    if (err instanceof Error && err.message?.includes("42P01")) {
      tableExists = false;
      return;
    }
    throw err;
  }
}

export async function getControls(): Promise<ControlsRow> {
  await ensureRow();
  if (!tableExists) return { ...CLOSED_DEFAULT };
  const [row] = await db
    .select()
    .from(tradingControls)
    .where(eq(tradingControls.id, 1))
    .limit(1);
  if (!row) return { ...CLOSED_DEFAULT };
  return {
    gateStatus: asGateStatus(row.gateStatus),
    gateReason: row.gateReason,
    gateSource: asGateSource(row.gateSource),
    peakEquity: num(row.peakEquity),
    regime: row.regime,
    regimeAsOf: row.regimeAsOf,
    regimePayload: row.regimePayload,
    lastReconciliationAt: row.lastReconciliationAt,
    lastReconciliationClean: row.lastReconciliationClean,
    quotesAsOf: row.quotesAsOf,
    positionsAsOf: row.positionsAsOf,
    ordersAsOf: row.ordersAsOf,
  };
}

export async function saveGate(next: {
  status: GateStatus;
  source: GateSource;
  reason: string;
}): Promise<void> {
  await ensureRow();
  if (!tableExists) return;
  await db
    .update(tradingControls)
    .set({
      gateStatus: next.status,
      gateSource: next.source,
      gateReason: next.reason || null,
      updatedAt: new Date(),
    })
    .where(eq(tradingControls.id, 1));
}

export async function saveReconciliationVerdict(
  at: Date,
  clean: boolean
): Promise<void> {
  await ensureRow();
  if (!tableExists) return;
  await db
    .update(tradingControls)
    .set({
      lastReconciliationAt: at,
      lastReconciliationClean: clean,
      updatedAt: new Date(),
    })
    .where(eq(tradingControls.id, 1));
}

export async function saveRegimeSnapshot(input: {
  regime: string;
  asOf: Date;
  payload: unknown;
}): Promise<void> {
  await ensureRow();
  if (!tableExists) return;
  await db
    .update(tradingControls)
    .set({
      regime: input.regime,
      regimeAsOf: input.asOf,
      regimePayload: input.payload,
      updatedAt: new Date(),
    })
    .where(eq(tradingControls.id, 1));
}

export async function clearRegimeSnapshot(): Promise<void> {
  await ensureRow();
  if (!tableExists) return;
  await db
    .update(tradingControls)
    .set({
      regime: null,
      regimeAsOf: null,
      regimePayload: null,
      updatedAt: new Date(),
    })
    .where(eq(tradingControls.id, 1));
}

export async function resolvePeakEquity(current: number): Promise<number> {
  const { nextPeak } = await import("@/lib/trading/decision-rules");
  await ensureRow();
  if (!tableExists) return current;
  const [maxRow] = await db
    .select({ peak: sql<string | null>`max(${riskSnapshots.peakEquity})` })
    .from(riskSnapshots);
  const floor = nextPeak(num(maxRow?.peak), current);
  const [row] = await db
    .update(tradingControls)
    .set({
      peakEquity: sql`GREATEST(COALESCE(${tradingControls.peakEquity}, ${floor.toFixed(2)}), ${floor.toFixed(2)})`,
      updatedAt: new Date(),
    })
    .where(eq(tradingControls.id, 1))
    .returning({ peak: tradingControls.peakEquity });
  return num(row?.peak) ?? floor;
}

const FRESHNESS_COLUMN = {
  quotes: "quotesAsOf",
  positions: "positionsAsOf",
  orders: "ordersAsOf",
} as const;

export async function markFreshness(
  source: "quotes" | "positions" | "orders"
): Promise<void> {
  await ensureRow();
  if (!tableExists) return;
  const column = FRESHNESS_COLUMN[source];
  await db
    .update(tradingControls)
    .set({ [column]: new Date(), updatedAt: new Date() })
    .where(eq(tradingControls.id, 1));
}

export async function saveHeartbeat(input: {
  name: string;
  result: "OK" | "ERROR";
  intervalSeconds: number;
}): Promise<void> {
  const now = new Date();
  const nextRun = new Date(now.getTime() + input.intervalSeconds * 1000);
  await db
    .insert(jobHeartbeats)
    .values({
      name: input.name,
      lastRun: now,
      nextRun,
      lastResult: input.result,
      intervalSeconds: Math.round(input.intervalSeconds),
    })
    .onConflictDoUpdate({
      target: jobHeartbeats.name,
      set: {
        lastRun: now,
        nextRun,
        lastResult: input.result,
        intervalSeconds: Math.round(input.intervalSeconds),
      },
    });
}

export async function listHeartbeats(
  names: string[]
): Promise<
  Array<{
    name: string;
    lastRun: string | null;
    nextRun: string | null;
    lastResult: "OK" | "ERROR" | "UNKNOWN";
    intervalSeconds: number;
  }>
> {
  const rows = await db.select().from(jobHeartbeats);
  const byName = new Map(rows.map((row) => [row.name, row]));
  return names.map((name) => {
    const row = byName.get(name);
    if (!row) {
      return {
        name,
        lastRun: null,
        nextRun: null,
        lastResult: "UNKNOWN" as const,
        intervalSeconds: 0,
      };
    }
    const result = row.lastResult === "OK" || row.lastResult === "ERROR" ? row.lastResult : "UNKNOWN";
    return {
      name,
      lastRun: row.lastRun?.toISOString() ?? null,
      nextRun: row.nextRun?.toISOString() ?? null,
      lastResult: result,
      intervalSeconds: row.intervalSeconds,
    };
  });
}
