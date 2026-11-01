/**
 * Reconciliation Service
 *
 * Implements the 8-step startup sequence from implementation-architecture.md §6:
 * 1. Replay WAL
 * 2. Fetch broker positions
 * 3. Compare to local positions
 * 4. Fetch broker orders
 * 5. Compare to local orders
 * 6. Verify protective stops
 * 7. Reconcile cash
 * 8. Record result
 *
 * Also: periodic (60s) and EOD reconciliation.
 */

import { db } from "@/lib/db";
import { positions, orders, reconciliationRuns } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { getBroker } from "@/lib/broker";
import { getOrphanedEntries, reconcileWalEntry } from "./order-wal";
import { transitionOrder } from "./order-state-machine";
import { emitEvent } from "./event-emitter";

export interface Discrepancy {
  type: "POSITION_MISMATCH" | "ORDER_MISMATCH" | "MISSING_STOP" | "CASH_MISMATCH" | "ORPHANED_WAL";
  severity: "CRITICAL" | "WARNING" | "INFO";
  symbol?: string;
  detail: string;
  localValue?: string;
  brokerValue?: string;
}

export interface ReconciliationResult {
  runType: "STARTUP" | "PERIODIC" | "EOD" | "MANUAL";
  positionsMatch: boolean;
  ordersMatch: boolean;
  cashMatch: boolean;
  discrepancies: Discrepancy[];
  durationMs: number;
}

/** Full startup reconciliation — blocks trading until complete */
export async function runStartupReconciliation(): Promise<ReconciliationResult> {
  const start = Date.now();
  const discrepancies: Discrepancy[] = [];

  // Step 1: Replay orphaned WAL entries
  const orphaned = await getOrphanedEntries();
  for (const entry of orphaned) {
    try {
      const broker = getBroker();
      // Try to find the order by client order ID
      const brokerOrder = await broker.getOrder(entry.clientOrderId);
      if (brokerOrder) {
        // Order exists at broker — reconcile
        if (brokerOrder.status === "Filled") {
          await transitionOrder(entry.clientOrderId, "FILLED", {
            brokerOrderId: brokerOrder.brokerOrderId,
            filledQty: brokerOrder.filledQty,
            avgFillPrice: brokerOrder.avgFillPrice?.toString(),
          });
        }
        await reconcileWalEntry(entry.walId);
      } else {
        discrepancies.push({
          type: "ORPHANED_WAL",
          severity: "WARNING",
          detail: `WAL entry ${entry.walId} (${entry.intent} ${entry.clientOrderId}) has no broker response`,
        });
      }
    } catch {
      discrepancies.push({
        type: "ORPHANED_WAL",
        severity: "WARNING",
        detail: `Failed to reconcile WAL entry ${entry.walId}`,
      });
    }
  }

  // Step 2-3: Position reconciliation
  const posDiscrepancies = await reconcilePositions();
  discrepancies.push(...posDiscrepancies);

  // Step 4-5: Order reconciliation
  const orderDiscrepancies = await reconcileOrders();
  discrepancies.push(...orderDiscrepancies);

  // Step 6: Verify protective stops
  const stopDiscrepancies = await verifyProtectiveStops();
  discrepancies.push(...stopDiscrepancies);

  // Step 7: Cash reconciliation
  const cashDiscrepancies = await reconcileCash();
  discrepancies.push(...cashDiscrepancies);

  const positionsMatch = posDiscrepancies.length === 0;
  const ordersMatch = orderDiscrepancies.length === 0;
  const cashMatch = cashDiscrepancies.length === 0;

  // Step 8: Record result
  const result: ReconciliationResult = {
    runType: "STARTUP",
    positionsMatch,
    ordersMatch,
    cashMatch,
    discrepancies,
    durationMs: Date.now() - start,
  };

  await db.insert(reconciliationRuns).values({
    runType: "STARTUP",
    broker: getBroker().broker,
    positionsMatch,
    ordersMatch,
    cashMatch,
    discrepancies: discrepancies as unknown as Record<string, unknown>,
  });

  // Emit alerts for critical discrepancies
  for (const d of discrepancies) {
    if (d.severity === "CRITICAL") {
      await emitEvent("reconciliation.critical", {
        type: d.type,
        symbol: d.symbol,
        detail: d.detail,
      });
    }
  }

  return result;
}

/** Periodic reconciliation — lighter, runs every 60s */
export async function runPeriodicReconciliation(): Promise<ReconciliationResult> {
  const start = Date.now();
  const discrepancies: Discrepancy[] = [];

  const posDiscrepancies = await reconcilePositions();
  discrepancies.push(...posDiscrepancies);

  const stopDiscrepancies = await verifyProtectiveStops();
  discrepancies.push(...stopDiscrepancies);

  const positionsMatch = posDiscrepancies.length === 0;

  const result: ReconciliationResult = {
    runType: "PERIODIC",
    positionsMatch,
    ordersMatch: true, // lighter check — skip order reconciliation
    cashMatch: true,
    discrepancies,
    durationMs: Date.now() - start,
  };

  await db.insert(reconciliationRuns).values({
    runType: "PERIODIC",
    broker: getBroker().broker,
    positionsMatch,
    ordersMatch: true,
    cashMatch: true,
    discrepancies: discrepancies as unknown as Record<string, unknown>,
  });

  return result;
}

/** EOD reconciliation — full */
export async function runEodReconciliation(): Promise<ReconciliationResult> {
  const result = await runStartupReconciliation();
  // Override run type
  await db.insert(reconciliationRuns).values({
    runType: "EOD",
    broker: getBroker().broker,
    positionsMatch: result.positionsMatch,
    ordersMatch: result.ordersMatch,
    cashMatch: result.cashMatch,
    discrepancies: result.discrepancies as unknown as Record<string, unknown>,
  });
  return { ...result, runType: "EOD" };
}

// ── Internal reconciliation steps ──

async function reconcilePositions(): Promise<Discrepancy[]> {
  const discrepancies: Discrepancy[] = [];

  try {
    const broker = getBroker();
    const brokerPositions = await broker.getPositions();
    const localPositions = await db
      .select()
      .from(positions)
      .where(eq(positions.status, "OPEN"));

    // Check broker positions exist locally
    const localSymbols = new Set(localPositions.map((p) => p.symbol));
    for (const bp of brokerPositions) {
      if (!localSymbols.has(bp.symbol)) {
        discrepancies.push({
          type: "POSITION_MISMATCH",
          severity: "WARNING",
          symbol: bp.symbol,
          detail: `Broker has position in ${bp.symbol} (qty: ${bp.quantity}) not tracked locally`,
          brokerValue: bp.quantity.toString(),
          localValue: "0",
        });
      }
    }

    // Check local positions exist at broker
    const brokerSymbols = new Set(brokerPositions.map((p) => p.symbol));
    for (const lp of localPositions) {
      if (!brokerSymbols.has(lp.symbol)) {
        discrepancies.push({
          type: "POSITION_MISMATCH",
          severity: "CRITICAL",
          symbol: lp.symbol,
          detail: `Local position in ${lp.symbol} (qty: ${lp.quantity}) not found at broker`,
          localValue: lp.quantity.toString(),
          brokerValue: "0",
        });
      }
    }

    // Check quantity matches
    const brokerMap = new Map(brokerPositions.map((p) => [p.symbol, p]));
    for (const lp of localPositions) {
      const bp = brokerMap.get(lp.symbol);
      if (bp && bp.quantity !== lp.quantity) {
        discrepancies.push({
          type: "POSITION_MISMATCH",
          severity: "WARNING",
          symbol: lp.symbol,
          detail: `Quantity mismatch for ${lp.symbol}: local=${lp.quantity}, broker=${bp.quantity}`,
          localValue: lp.quantity.toString(),
          brokerValue: bp.quantity.toString(),
        });
      }
    }
  } catch (err) {
    discrepancies.push({
      type: "POSITION_MISMATCH",
      severity: "CRITICAL",
      detail: `Position reconciliation failed: ${err instanceof Error ? err.message : "Unknown"}`,
    });
  }

  return discrepancies;
}

async function reconcileOrders(): Promise<Discrepancy[]> {
  const discrepancies: Discrepancy[] = [];

  try {
    const broker = getBroker();
    const brokerOrders = await broker.getOpenOrders();
    const localOrders = await db
      .select()
      .from(orders)
      .where(
        inArray(orders.status, ["SUBMITTED", "PARTIALLY_FILLED"])
      );

    // Check broker orders tracked locally
    const localClientIds = new Set(localOrders.map((o) => o.clientOrderId));
    for (const bo of brokerOrders) {
      if (bo.clientOrderId && !localClientIds.has(bo.clientOrderId)) {
        discrepancies.push({
          type: "ORDER_MISMATCH",
          severity: "WARNING",
          symbol: bo.symbol,
          detail: `Broker order ${bo.brokerOrderId} (${bo.symbol}) not tracked locally`,
        });
      }
    }
  } catch (err) {
    discrepancies.push({
      type: "ORDER_MISMATCH",
      severity: "WARNING",
      detail: `Order reconciliation failed: ${err instanceof Error ? err.message : "Unknown"}`,
    });
  }

  return discrepancies;
}

async function verifyProtectiveStops(): Promise<Discrepancy[]> {
  const discrepancies: Discrepancy[] = [];

  try {
    const localPositions = await db
      .select()
      .from(positions)
      .where(eq(positions.status, "OPEN"));

    const broker = getBroker();
    const brokerOrders = await broker.getOpenOrders();
    const activeStopSymbols = new Set(
      brokerOrders
        .filter((o) => o.orderType === "STOP" && o.side === "SELL")
        .map((o) => o.symbol)
    );

    for (const pos of localPositions) {
      if (!activeStopSymbols.has(pos.symbol)) {
        discrepancies.push({
          type: "MISSING_STOP",
          severity: "CRITICAL",
          symbol: pos.symbol,
          detail: `CRITICAL: No active stop-loss order for open position ${pos.symbol} (qty: ${pos.quantity})`,
        });
      }
    }
  } catch (err) {
    discrepancies.push({
      type: "MISSING_STOP",
      severity: "CRITICAL",
      detail: `Stop verification failed: ${err instanceof Error ? err.message : "Unknown"}`,
    });
  }

  return discrepancies;
}

async function reconcileCash(): Promise<Discrepancy[]> {
  const discrepancies: Discrepancy[] = [];

  try {
    const broker = getBroker();
    const balances = await broker.getBalances();

    // For now, just verify cash is non-negative
    if (balances.cash < 0) {
      discrepancies.push({
        type: "CASH_MISMATCH",
        severity: "WARNING",
        detail: `Negative cash balance: $${balances.cash.toFixed(2)}`,
      });
    }
  } catch (err) {
    discrepancies.push({
      type: "CASH_MISMATCH",
      severity: "WARNING",
      detail: `Cash reconciliation failed: ${err instanceof Error ? err.message : "Unknown"}`,
    });
  }

  return discrepancies;
}

/** Get latest reconciliation result */
export async function getLatestReconciliation() {
  const [latest] = await db
    .select()
    .from(reconciliationRuns)
    .orderBy(reconciliationRuns.runAt)
    .limit(1);
  return latest ?? null;
}

/** Get reconciliation history */
export async function getReconciliationHistory(limit = 20) {
  return db
    .select()
    .from(reconciliationRuns)
    .orderBy(reconciliationRuns.runAt)
    .limit(limit);
}
