/**
 * Order Service — submission, tracking, cancellation
 *
 * Implements: WAL-protected submission, bracket order building,
 * fill handling, cancellation, and order polling.
 */

import { db } from "@/lib/db";
import { orders } from "@/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { getBroker } from "@/lib/broker";
import type { SubmitOrderPayload, SubmitBracketPayload, SubmitOrderResult } from "@/lib/broker/types";
import { transitionOrder } from "./order-state-machine";
import { writeWalIntent, writeWalResponse, reconcileWalEntry } from "./order-wal";
import { emitEvent } from "./event-emitter";
import { assertNewEntryAllowed } from "./entry-preflight";

/** Generate a unique client order ID */
export function generateClientOrderId(
  proposalId: string,
  role: "ENTRY" | "STOP" | "TARGET"
): string {
  const ts = Date.now().toString(36);
  return `ar-${proposalId.slice(0, 8)}-${role.toLowerCase()}-${ts}`;
}

/** Create order record in DB (PENDING_NEW state) */
export async function createOrderRecord(params: {
  clientOrderId: string;
  proposalId?: string;
  approvalId?: string;
  symbol: string;
  side: "BUY" | "SELL";
  orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  quantity: number;
  limitPrice?: string;
  stopPrice?: string;
  timeInForce: string;
  broker: string;
  accountId: string;
  mode: string;
  bracketRole?: string;
  parentOrderId?: number;
}) {
  const [order] = await db
    .insert(orders)
    .values({
      clientOrderId: params.clientOrderId,
      proposalId: params.proposalId,
      approvalId: params.approvalId,
      symbol: params.symbol,
      side: params.side,
      orderType: params.orderType,
      quantity: params.quantity,
      limitPrice: params.limitPrice,
      stopPrice: params.stopPrice,
      timeInForce: params.timeInForce,
      broker: params.broker,
      accountId: params.accountId,
      mode: params.mode,
      bracketRole: params.bracketRole,
      parentOrderId: params.parentOrderId,
      status: "PENDING_NEW",
    })
    .returning();

  return order;
}

/** Check if market is open before order submission */
export async function checkMarketOpen(): Promise<{ open: boolean; message: string }> {
  try {
    const broker = getBroker();
    if (!broker.getMarketClock) {
      return { open: true, message: "Market clock not available, proceeding" };
    }
    const clock = await broker.getMarketClock();
    if (clock.is_open) {
      return { open: true, message: "Market is open" };
    }
    const nextOpen = new Date(clock.next_open);
    return {
      open: false,
      message: `Market is closed. Next open: ${nextOpen.toLocaleString()}`,
    };
  } catch {
    // Fail open — don't block orders if clock check fails
    return { open: true, message: "Market clock check failed, proceeding" };
  }
}

/** Submit order with WAL protection */
export async function submitOrderWithWal(
  payload: SubmitOrderPayload,
  orderId: number
): Promise<SubmitOrderResult> {
  // 0. Market clock pre-flight (warn for market orders, block nothing)
  const clockCheck = await checkMarketOpen();
  if (!clockCheck.open && payload.orderType === "MARKET") {
    return {
      success: false,
      clientOrderId: payload.clientOrderId,
      status: "FAILED",
      error: `Cannot submit market order: ${clockCheck.message}`,
    };
  }

  // 1. Write WAL intent
  const walId = await writeWalIntent(payload.clientOrderId, "SUBMIT", {
    ...payload,
    dbOrderId: orderId,
  });

  try {
    // 2. Call broker
    const broker = getBroker();
    const result = await broker.submitOrder(payload);

    // 3. Write broker response to WAL
    await writeWalResponse(walId, result as unknown as Record<string, unknown>);

    // 4. Transition order state
    if (result.success) {
      await transitionOrder(payload.clientOrderId, "ACCEPTED", {
        brokerOrderId: result.brokerOrderId,
      });
      await reconcileWalEntry(walId);
      await emitEvent("order.accepted", {
        clientOrderId: payload.clientOrderId,
        brokerOrderId: result.brokerOrderId,
        symbol: payload.symbol,
      });
    } else if (result.status === "FAILED") {
      await transitionOrder(payload.clientOrderId, "FAILED");
      await reconcileWalEntry(walId);
      await emitEvent("order.rejected", {
        clientOrderId: payload.clientOrderId,
        error: result.error,
        symbol: payload.symbol,
      });
    }
    // UNKNOWN / CONFIRMATION_REQUIRED — leave in PENDING_NEW for reconciliation

    return result;
  } catch (err) {
    // Broker call failed — WAL has intent but no response → orphaned
    // Reconciliation will pick this up on next run
    await transitionOrder(payload.clientOrderId, "FAILED");
    return {
      success: false,
      clientOrderId: payload.clientOrderId,
      status: "FAILED",
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

/** Submit a bracket order (entry + stop + target) */
export async function submitBracketWithWal(params: {
  proposalId: string;
  approvalId: string;
  symbol: string;
  side: "BUY" | "SELL";
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  quantity: number;
  entryOrderType: "LIMIT" | "MARKET";
  broker: string;
  accountId: string;
  mode: string;
}): Promise<{ entryResult: SubmitOrderResult; stopResult: SubmitOrderResult; targetResult: SubmitOrderResult }> {
  const brokerForQuote = getBroker();
  let liveQuote;
  try {
    liveQuote = await brokerForQuote.getQuote(params.symbol);
  } catch {
    liveQuote = undefined;
  }
  const gate = await assertNewEntryAllowed({ quote: liveQuote, requireQuote: true });
  if (!gate.allowed) {
    const blocked: SubmitOrderResult = {
      success: false,
      clientOrderId: "",
      status: "FAILED",
      error: gate.reason,
    };
    return { entryResult: blocked, stopResult: blocked, targetResult: blocked };
  }

  const oppositeSide = params.side === "BUY" ? "SELL" as const : "BUY" as const;

  const entryClientId = generateClientOrderId(params.proposalId, "ENTRY");
  const stopClientId = generateClientOrderId(params.proposalId, "STOP");
  const targetClientId = generateClientOrderId(params.proposalId, "TARGET");

  // Create DB records
  const entryOrder = await createOrderRecord({
    clientOrderId: entryClientId,
    proposalId: params.proposalId,
    approvalId: params.approvalId,
    symbol: params.symbol,
    side: params.side,
    orderType: params.entryOrderType,
    quantity: params.quantity,
    limitPrice: params.entryPrice.toFixed(4),
    timeInForce: "DAY",
    broker: params.broker,
    accountId: params.accountId,
    mode: params.mode,
    bracketRole: "ENTRY",
  });

  await createOrderRecord({
    clientOrderId: stopClientId,
    proposalId: params.proposalId,
    symbol: params.symbol,
    side: oppositeSide,
    orderType: "STOP",
    quantity: params.quantity,
    stopPrice: params.stopPrice.toFixed(4),
    timeInForce: "GTC",
    broker: params.broker,
    accountId: params.accountId,
    mode: params.mode,
    bracketRole: "STOP_LOSS",
    parentOrderId: entryOrder.id,
  });

  await createOrderRecord({
    clientOrderId: targetClientId,
    proposalId: params.proposalId,
    symbol: params.symbol,
    side: oppositeSide,
    orderType: "LIMIT",
    quantity: params.quantity,
    limitPrice: params.targetPrice.toFixed(4),
    timeInForce: "GTC",
    broker: params.broker,
    accountId: params.accountId,
    mode: params.mode,
    bracketRole: "TAKE_PROFIT",
    parentOrderId: entryOrder.id,
  });

  // Build bracket payload
  const bracketPayload: SubmitBracketPayload = {
    entry: {
      symbol: params.symbol,
      side: params.side,
      orderType: params.entryOrderType,
      quantity: params.quantity,
      limitPrice: params.entryPrice,
      timeInForce: "DAY",
      clientOrderId: entryClientId,
    },
    stopLoss: {
      symbol: params.symbol,
      side: oppositeSide,
      orderType: "STOP",
      quantity: params.quantity,
      stopPrice: params.stopPrice,
      timeInForce: "GTC",
      clientOrderId: stopClientId,
    },
    takeProfit: {
      symbol: params.symbol,
      side: oppositeSide,
      orderType: "LIMIT",
      quantity: params.quantity,
      limitPrice: params.targetPrice,
      timeInForce: "GTC",
      clientOrderId: targetClientId,
    },
  };

  // WAL + submit
  const walId = await writeWalIntent(entryClientId, "SUBMIT", {
    bracketPayload,
    proposalId: params.proposalId,
  });

  try {
    const broker = getBroker();
    const results = await broker.submitBracket(bracketPayload);
    await writeWalResponse(walId, results as unknown as Record<string, unknown>);

    // Transition states
    for (const result of results) {
      if (result.success) {
        await transitionOrder(result.clientOrderId, "ACCEPTED", {
          brokerOrderId: result.brokerOrderId,
        });
      }
    }
    await reconcileWalEntry(walId);

    await emitEvent("order.bracket_submitted", {
      proposalId: params.proposalId,
      symbol: params.symbol,
      entryClientId,
      stopClientId,
      targetClientId,
    });

    return {
      entryResult: results[0],
      stopResult: results[1],
      targetResult: results[2],
    };
  } catch (err) {
    // All orders fail on bracket submission failure
    for (const cid of [entryClientId, stopClientId, targetClientId]) {
      await transitionOrder(cid, "FAILED");
    }
    const errorResult: SubmitOrderResult = {
      success: false,
      clientOrderId: entryClientId,
      status: "FAILED",
      error: err instanceof Error ? err.message : "Bracket submission failed",
    };
    return { entryResult: errorResult, stopResult: errorResult, targetResult: errorResult };
  }
}

/** Cancel an order */
export async function cancelOrder(clientOrderId: string): Promise<{ success: boolean; error?: string }> {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.clientOrderId, clientOrderId))
    .limit(1);

  if (!order) return { success: false, error: "Order not found" };
  if (!order.brokerOrderId) return { success: false, error: "No broker order ID" };

  const walId = await writeWalIntent(clientOrderId, "CANCEL", {
    brokerOrderId: order.brokerOrderId,
  });

  try {
    const broker = getBroker();
    const result = await broker.cancelOrder(order.brokerOrderId);
    await writeWalResponse(walId, result as unknown as Record<string, unknown>);

    if (result.success) {
      await transitionOrder(clientOrderId, "CANCELED");
      await reconcileWalEntry(walId);
      await emitEvent("order.canceled", {
        clientOrderId,
        symbol: order.symbol,
      });
    }

    return result;
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Cancel failed",
    };
  }
}

/** List orders with optional filters */
export async function listOrders(filters?: {
  status?: string;
  symbol?: string;
  limit?: number;
}) {
  let query = db.select().from(orders).orderBy(desc(orders.createdAt));

  const conditions = [];
  if (filters?.status) {
    conditions.push(eq(orders.status, filters.status));
  }
  if (filters?.symbol) {
    conditions.push(eq(orders.symbol, filters.symbol.toUpperCase()));
  }

  if (conditions.length > 0) {
    query = query.where(and(...conditions)) as typeof query;
  }

  if (filters?.limit) {
    query = query.limit(filters.limit) as typeof query;
  }

  return query;
}

/** Get a single order by client order ID */
export async function getOrderByClientId(clientOrderId: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.clientOrderId, clientOrderId))
    .limit(1);
  return order ?? null;
}

/** Get bracket children for an entry order */
export async function getBracketChildren(entryOrderId: number) {
  return db
    .select()
    .from(orders)
    .where(eq(orders.parentOrderId, entryOrderId));
}

/** Replace a stop-loss order at the broker with a new stop price */
export async function replaceStopOrder(
  stopOrderDbId: number,
  newStopPrice: number
): Promise<{ success: boolean; error?: string }> {
  const [stopOrder] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, stopOrderDbId))
    .limit(1);

  if (!stopOrder) return { success: false, error: "Stop order not found" };
  if (!stopOrder.brokerOrderId) return { success: false, error: "Stop order has no broker ID" };

  if (stopOrder.status !== "ACCEPTED" && stopOrder.status !== "PARTIALLY_FILLED") {
    return { success: false, error: `Stop order is ${stopOrder.status}, cannot replace` };
  }

  const broker = getBroker();
  const result = await broker.replaceOrder(stopOrder.brokerOrderId, {
    stopPrice: newStopPrice,
  });

  if (result.success) {
    await db
      .update(orders)
      .set({
        stopPrice: newStopPrice.toFixed(4),
        brokerOrderId: result.brokerOrderId ?? stopOrder.brokerOrderId,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, stopOrderDbId));
    await emitEvent("order.replaced", {
      clientOrderId: stopOrder.clientOrderId,
      symbol: stopOrder.symbol,
      field: "stopPrice",
      newValue: newStopPrice,
    });
  }

  return { success: result.success, error: result.error };
}

/** Replace a take-profit order at the broker with a new limit price */
export async function replaceTargetOrder(
  targetOrderDbId: number,
  newTargetPrice: number
): Promise<{ success: boolean; error?: string }> {
  const [targetOrder] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, targetOrderDbId))
    .limit(1);

  if (!targetOrder) return { success: false, error: "Target order not found" };
  if (!targetOrder.brokerOrderId) return { success: false, error: "Target order has no broker ID" };

  if (targetOrder.status !== "ACCEPTED" && targetOrder.status !== "PARTIALLY_FILLED") {
    return { success: false, error: `Target order is ${targetOrder.status}, cannot replace` };
  }

  const broker = getBroker();
  const result = await broker.replaceOrder(targetOrder.brokerOrderId, {
    limitPrice: newTargetPrice,
  });

  if (result.success) {
    await db
      .update(orders)
      .set({
        limitPrice: newTargetPrice.toFixed(4),
        brokerOrderId: result.brokerOrderId ?? targetOrder.brokerOrderId,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, targetOrderDbId));
    await emitEvent("order.replaced", {
      clientOrderId: targetOrder.clientOrderId,
      symbol: targetOrder.symbol,
      field: "limitPrice",
      newValue: newTargetPrice,
    });
  }

  return { success: result.success, error: result.error };
}

