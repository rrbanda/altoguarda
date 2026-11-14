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
import { positions, orders, reconciliationRuns, proposals } from "@/db/schema";
import { eq, and, inArray, desc } from "drizzle-orm";
import { getBroker } from "@/lib/broker";
import { getOrphanedEntries, reconcileWalEntry } from "./order-wal";
import { transitionOrder } from "./order-state-machine";
import { emitEvent } from "./event-emitter";
import { applyReconciliationVerdict } from "./trading-gate";
import { recordFreshness } from "./health-service";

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

  for (const d of discrepancies) {
    if (d.severity === "CRITICAL") {
      await emitEvent("reconciliation.critical", {
        type: d.type,
        symbol: d.symbol,
        detail: d.detail,
      });
    }
  }

  await applyReconciliationVerdict(discrepancies);

  return result;
}

/** Periodic reconciliation — runs every 60s, includes order sync */
export async function runPeriodicReconciliation(): Promise<ReconciliationResult> {
  const start = Date.now();
  const discrepancies: Discrepancy[] = [];

  const orderDiscrepancies = await reconcileOrders();
  discrepancies.push(...orderDiscrepancies);

  const posDiscrepancies = await reconcilePositions();
  discrepancies.push(...posDiscrepancies);

  const stopDiscrepancies = await verifyProtectiveStops();
  discrepancies.push(...stopDiscrepancies);

  const positionsMatch = posDiscrepancies.length === 0;
  const ordersMatch = orderDiscrepancies.filter(d => d.severity !== "INFO").length === 0;

  const result: ReconciliationResult = {
    runType: "PERIODIC",
    positionsMatch,
    ordersMatch,
    cashMatch: true,
    discrepancies,
    durationMs: Date.now() - start,
  };

  await db.insert(reconciliationRuns).values({
    runType: "PERIODIC",
    broker: getBroker().broker,
    positionsMatch,
    ordersMatch,
    cashMatch: true,
    discrepancies: discrepancies as unknown as Record<string, unknown>,
  });

  await applyReconciliationVerdict(discrepancies);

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
    await recordFreshness("positions");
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

    // 1. Sync local ACCEPTED/PARTIALLY_FILLED orders with broker state
    const localPending = await db
      .select()
      .from(orders)
      .where(
        inArray(orders.status, ["ACCEPTED", "PARTIALLY_FILLED"])
      );

    for (const localOrder of localPending) {
      if (!localOrder.brokerOrderId) continue;
      try {
        let brokerOrder = await broker.getOrder(localOrder.brokerOrderId);

        // Handle synthetic bracket leg IDs (e.g., "parentId-stop", "parentId-target")
        // Alpaca bracket orders assign real IDs to legs; our adapter creates synthetic ones
        if (!brokerOrder && (localOrder.brokerOrderId.endsWith("-stop") || localOrder.brokerOrderId.endsWith("-target"))) {
          const parentBrokerId = localOrder.brokerOrderId.replace(/-stop$|-target$/, "");
          const parentOrder = await broker.getOrder(parentBrokerId, true);
          if (parentOrder?.legs) {
            const isStop = localOrder.brokerOrderId.endsWith("-stop");
            const leg = parentOrder.legs.find(l =>
              isStop
                ? (l.orderType === "STOP" || l.orderType === "TRAILING_STOP")
                : l.orderType === "LIMIT"
            );
            if (leg) {
              brokerOrder = leg;
              await db.update(orders)
                .set({ brokerOrderId: leg.brokerOrderId, updatedAt: new Date() })
                .where(eq(orders.id, localOrder.id));
            }
          }
        }

        if (!brokerOrder) continue;

        const brokerStatus = brokerOrder.status as string;

        if (brokerStatus === "FILLED" && localOrder.status !== "FILLED") {
          await transitionOrder(localOrder.clientOrderId, "FILLED", {
            filledQty: brokerOrder.filledQty,
            avgFillPrice: brokerOrder.avgFillPrice?.toFixed(4),
            filledAt: brokerOrder.filledAt ? new Date(brokerOrder.filledAt) : new Date(),
          });
          await handleFillSideEffects(localOrder, brokerOrder);
          discrepancies.push({
            type: "ORDER_MISMATCH",
            severity: "INFO",
            symbol: localOrder.symbol,
            detail: `Synced ${localOrder.clientOrderId} to FILLED (avg price: ${brokerOrder.avgFillPrice})`,
          });
        } else if ((brokerStatus === "CANCELED" || brokerStatus === "CANCELLED") && localOrder.status !== "CANCELED") {
          await transitionOrder(localOrder.clientOrderId, "CANCELED");
          discrepancies.push({
            type: "ORDER_MISMATCH",
            severity: "INFO",
            symbol: localOrder.symbol,
            detail: `Synced ${localOrder.clientOrderId} to CANCELED`,
          });
        } else if (brokerStatus === "REJECTED" && localOrder.status !== "REJECTED") {
          await transitionOrder(localOrder.clientOrderId, "REJECTED");
          discrepancies.push({
            type: "ORDER_MISMATCH",
            severity: "WARNING",
            symbol: localOrder.symbol,
            detail: `Synced ${localOrder.clientOrderId} to REJECTED`,
          });
        } else if (brokerStatus === "PARTIALLY_FILLED" && localOrder.status === "ACCEPTED") {
          await transitionOrder(localOrder.clientOrderId, "PARTIALLY_FILLED", {
            filledQty: brokerOrder.filledQty,
            avgFillPrice: brokerOrder.avgFillPrice?.toFixed(4),
          });
          discrepancies.push({
            type: "ORDER_MISMATCH",
            severity: "INFO",
            symbol: localOrder.symbol,
            detail: `Synced ${localOrder.clientOrderId} to PARTIALLY_FILLED (${brokerOrder.filledQty}/${brokerOrder.quantity})`,
          });
        }
      } catch (err) {
        discrepancies.push({
          type: "ORDER_MISMATCH",
          severity: "WARNING",
          symbol: localOrder.symbol,
          detail: `Failed to query broker for order ${localOrder.clientOrderId}: ${err instanceof Error ? err.message : "Unknown"}`,
        });
      }
    }

    // 2. Check for untracked open broker orders
    const brokerOpenOrders = await broker.getOpenOrders();
    await recordFreshness("orders");
    const localClientIds = new Set(localPending.map((o) => o.clientOrderId));
    const localBrokerIds = new Set(localPending.map((o) => o.brokerOrderId).filter(Boolean));
    for (const bo of brokerOpenOrders) {
      const trackedByClient = bo.clientOrderId && localClientIds.has(bo.clientOrderId);
      const trackedByBroker = bo.brokerOrderId && localBrokerIds.has(bo.brokerOrderId);
      if (!trackedByClient && !trackedByBroker) {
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

/** Handle side effects when an order fill is detected during reconciliation */
async function handleFillSideEffects(
  localOrder: typeof orders.$inferSelect,
  brokerOrder: { filledQty: number; avgFillPrice?: number; filledAt?: string }
): Promise<void> {
  if (localOrder.bracketRole === "ENTRY" && localOrder.side === "BUY") {
    // Entry order filled — create a position
    const existing = await db
      .select()
      .from(positions)
      .where(and(
        eq(positions.symbol, localOrder.symbol),
        eq(positions.status, "OPEN")
      ))
      .limit(1);

    if (existing.length === 0) {
      const stopOrder = await db
        .select()
        .from(orders)
        .where(and(
          eq(orders.parentOrderId, localOrder.id),
          eq(orders.bracketRole, "STOP_LOSS")
        ))
        .limit(1);

      const targetOrder = await db
        .select()
        .from(orders)
        .where(and(
          eq(orders.parentOrderId, localOrder.id),
          eq(orders.bracketRole, "TAKE_PROFIT")
        ))
        .limit(1);

      const avgPrice = brokerOrder.avgFillPrice?.toString() ?? localOrder.limitPrice ?? "0";
      const stopPrice = stopOrder[0]?.stopPrice ?? "0";
      const initialRisk = (
        (parseFloat(avgPrice) - parseFloat(stopPrice)) * brokerOrder.filledQty
      ).toFixed(4);

      let setupType = "SEPA";
      let regimeAtEntry = "MODERATE";
      let sector: string | undefined;
      let targetPrice: string | undefined;
      if (localOrder.proposalId) {
        const [proposal] = await db
          .select()
          .from(proposals)
          .where(eq(proposals.proposalId, localOrder.proposalId))
          .limit(1);
        if (proposal) {
          setupType = proposal.setupType ?? setupType;
          regimeAtEntry = proposal.regimeAtPlan ?? regimeAtEntry;
          sector = (proposal.instrumentIdentity as Record<string, string> | null)?.sector;
          targetPrice = proposal.targetPrice ?? undefined;
        }
      }

      await db.insert(positions).values({
        symbol: localOrder.symbol,
        quantity: brokerOrder.filledQty,
        avgEntryPrice: avgPrice,
        entryOrderId: localOrder.id,
        stopOrderId: stopOrder[0]?.id,
        targetOrderId: targetOrder[0]?.id,
        proposalId: localOrder.proposalId,
        setupType,
        sector,
        entryDate: brokerOrder.filledAt
          ? new Date(brokerOrder.filledAt).toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0],
        regimeAtEntry,
        initialRisk,
        currentStop: stopPrice,
        targetPrice: targetPrice ?? targetOrder[0]?.limitPrice,
        status: "OPEN",
        broker: localOrder.broker,
        accountId: localOrder.accountId,
      });
      console.log(
        `[reconciliation] Created position for ${localOrder.symbol} (qty: ${brokerOrder.filledQty}, entry: ${avgPrice})`
      );
      await emitEvent("position.opened", {
        symbol: localOrder.symbol,
        quantity: brokerOrder.filledQty,
        avgEntryPrice: avgPrice,
      });
    }
  } else if (
    (localOrder.bracketRole === "STOP_LOSS" || localOrder.bracketRole === "TAKE_PROFIT" || localOrder.bracketRole === "CLOSE") &&
    localOrder.side === "SELL"
  ) {
    // Exit order filled — close the position
    const openPosition = await db
      .select()
      .from(positions)
      .where(and(
        eq(positions.symbol, localOrder.symbol),
        eq(positions.status, "OPEN")
      ))
      .limit(1);

    if (openPosition.length > 0) {
      const exitPrice = brokerOrder.avgFillPrice?.toFixed(4) ?? "0";
      const entryPrice = parseFloat(openPosition[0].avgEntryPrice);
      const exitPriceNum = parseFloat(exitPrice);
      const initialRisk = parseFloat(openPosition[0].initialRisk);
      const gainLoss = (exitPriceNum - entryPrice) * openPosition[0].quantity;
      const rMultiple = initialRisk !== 0 ? (gainLoss / initialRisk).toFixed(4) : "0";
      const exitReasonMap: Record<string, string> = {
        STOP_LOSS: "STOP_HIT",
        TAKE_PROFIT: "TARGET_HIT",
        CLOSE: "DISCRETIONARY",
      };
      const exitReason = exitReasonMap[localOrder.bracketRole!] ?? "DISCRETIONARY";

      await db
        .update(positions)
        .set({
          status: "CLOSED",
          exitPrice,
          exitDate: brokerOrder.filledAt
            ? new Date(brokerOrder.filledAt).toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0],
          exitReason,
          rMultiple,
          updatedAt: new Date(),
        })
        .where(eq(positions.id, openPosition[0].id));
      console.log(
        `[reconciliation] Closed position for ${localOrder.symbol} (${exitReason}, R: ${rMultiple})`
      );
      await emitEvent("position.closed", {
        symbol: localOrder.symbol,
        exitReason,
        exitPrice,
        rMultiple,
      });
    }
  }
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
    const activeStops = brokerOrders.filter(
      (o) => o.orderType === "STOP" && o.side === "SELL"
    );
    const activeStopsBySymbol = new Map(
      activeStops.map((o) => [o.symbol, o])
    );

    // Also check local ACCEPTED stop-loss orders — Alpaca bracket legs may
    // not appear in getOpenOrders() as top-level orders
    const localStopOrders = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.bracketRole, "STOP_LOSS"),
          inArray(orders.status, ["ACCEPTED", "PARTIALLY_FILLED"])
        )
      );
    const localStopsBySymbol = new Map(
      localStopOrders.map((o) => [o.symbol, o])
    );

    for (const pos of localPositions) {
      let brokerStop = activeStopsBySymbol.get(pos.symbol);

      // Fallback: if getOpenOrders didn't return a stop, check via the
      // local stop-loss order's brokerOrderId (handles Alpaca bracket legs)
      if (!brokerStop) {
        const localStop = localStopsBySymbol.get(pos.symbol);
        if (localStop?.brokerOrderId) {
          try {
            const fetched = await broker.getOrder(localStop.brokerOrderId);
            if (fetched && !["FILLED", "CANCELED", "EXPIRED", "REJECTED"].includes(fetched.status)) {
              brokerStop = fetched;
            }
          } catch { /* order not found at broker */ }
        }
      }

      if (!brokerStop) {
        discrepancies.push({
          type: "MISSING_STOP",
          severity: "CRITICAL",
          symbol: pos.symbol,
          detail: `CRITICAL: No active stop-loss order for open position ${pos.symbol} (qty: ${pos.quantity})`,
        });
        continue;
      }

      // Repair positions with invalid stop price (0 or missing) from broker data
      const localStopPrice = parseFloat(pos.currentStop ?? "0");
      if (localStopPrice === 0 && brokerStop.stopPrice && brokerStop.stopPrice > 0) {
        const repairedStop = brokerStop.stopPrice.toFixed(4);
        const entryPrice = parseFloat(pos.avgEntryPrice);
        const repairedRisk = (
          (entryPrice - brokerStop.stopPrice) * pos.quantity
        ).toFixed(4);

        await db
          .update(positions)
          .set({
            currentStop: repairedStop,
            initialRisk: repairedRisk,
            updatedAt: new Date(),
          })
          .where(eq(positions.id, pos.id));

        // Also repair the local stop-loss order's parentOrderId if it's unlinked
        if (pos.entryOrderId) {
          await db
            .update(orders)
            .set({ parentOrderId: pos.entryOrderId, updatedAt: new Date() })
            .where(
              and(
                eq(orders.symbol, pos.symbol),
                eq(orders.bracketRole, "STOP_LOSS"),
                inArray(orders.status, ["ACCEPTED", "PARTIALLY_FILLED"])
              )
            );
        }

        discrepancies.push({
          type: "POSITION_MISMATCH",
          severity: "INFO",
          symbol: pos.symbol,
          detail: `Repaired ${pos.symbol} stop from 0 to ${repairedStop} (broker stop order), recalculated risk to ${repairedRisk}`,
          localValue: "0",
          brokerValue: repairedStop,
        });
        console.log(
          `[reconciliation] Repaired ${pos.symbol} stop: 0 → ${repairedStop}, risk: ${repairedRisk}`
        );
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
    .orderBy(desc(reconciliationRuns.runAt))
    .limit(1);
  return latest ?? null;
}

/** Get reconciliation history */
export async function getReconciliationHistory(limit = 20) {
  return db
    .select()
    .from(reconciliationRuns)
    .orderBy(desc(reconciliationRuns.runAt))
    .limit(limit);
}
