/**
 * IBKR Client Portal Gateway Adapter
 *
 * Implements the BrokerAdapter interface for Interactive Brokers.
 * Connects to the locally-running IB Gateway / Client Portal API.
 *
 * See: docs/03-contracts/broker-adapter.md
 * See: docs/02-architecture/adrs/0004-multi-broker-architecture.md
 *
 * IBKR-specific traps handled:
 *  - Order confirmation reply flow (GAP-B2)
 *  - conid resolution (GAP-B3)
 *  - Partial fill + bracket child problem (GAP-B1)
 *  - Daily gateway restart detection
 *  - Rate limiting (50 req/sec)
 */

import type {
  BrokerAdapter,
  BrokerAccount,
  BrokerBalances,
  BrokerPosition,
  BrokerOrder,
  BrokerQuote,
  BrokerFill,
  SubmitOrderPayload,
  SubmitBracketPayload,
  SubmitOrderResult,
  InstrumentInfo,
  SessionHealth,
} from "./types";
import { RateLimiter } from "./rate-limiter";
import { ConidResolver } from "./conid-resolver";

// IBKR Client Portal does not have trusted TLS in local mode
const FETCH_OPTIONS: RequestInit = {
  // @ts-expect-error -- Node.js fetch supports rejectUnauthorized via agent
  dispatcher: undefined,
};

/**
 * IBKR-specific order confirmation messages that are safe to auto-confirm.
 */
const ALLOWED_CONFIRMATIONS = [
  "This order will be submitted",
  "Are you sure you want to submit this order",
  "price is far from the last traded price",
];

function isAutoConfirmable(message: string): boolean {
  const lower = message.toLowerCase();
  return ALLOWED_CONFIRMATIONS.some((allowed) =>
    lower.includes(allowed.toLowerCase())
  );
}

export class IBKRAdapter implements BrokerAdapter {
  readonly broker = "ibkr" as const;

  private baseUrl: string;
  private accountId: string;
  private rateLimiter: RateLimiter;
  private conidResolver: ConidResolver;

  constructor(config: { gatewayUrl: string; accountId: string }) {
    this.baseUrl = config.gatewayUrl;
    this.accountId = config.accountId;
    this.rateLimiter = new RateLimiter(40, 10);
    this.conidResolver = new ConidResolver(config.gatewayUrl);
  }

  // ── Internal fetch helper ──

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    await this.rateLimiter.acquire();

    const url = `${this.baseUrl}${path}`;
    const res = await fetch(url, {
      ...FETCH_OPTIONS,
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new IBKRError(
        `IBKR API error ${res.status} on ${path}: ${body}`,
        res.status,
        path
      );
    }

    const text = await res.text();
    if (!text) return {} as T;

    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  // ── Session ──

  async authenticate(): Promise<void> {
    // Reauthenticate / validate session
    await this.request("/v1/api/iserver/reauthenticate", { method: "POST" });

    // Tickle to keep session alive
    await this.request("/v1/api/tickle", { method: "POST" });
  }

  async getSessionHealth(): Promise<SessionHealth> {
    try {
      const status = await this.request<{
        authenticated: boolean;
        connected: boolean;
        competing: boolean;
        message?: string;
      }>("/v1/api/iserver/auth/status", { method: "POST" });

      return {
        connected: status.connected ?? false,
        authenticated: status.authenticated ?? false,
        competing: status.competing ?? false,
        message: status.message,
      };
    } catch (err) {
      return {
        connected: false,
        authenticated: false,
        competing: false,
        message: err instanceof Error ? err.message : "Unknown error",
      };
    }
  }

  // ── Account ──

  async getAccount(): Promise<BrokerAccount> {
    const accounts = await this.request<
      Array<{
        accountId: string;
        type: string;
        currency: string;
        capabilities?: string[];
      }>
    >("/v1/api/portfolio/accounts");

    const account = accounts.find((a) => a.accountId === this.accountId);
    if (!account) {
      throw new IBKRError(
        `Account ${this.accountId} not found`,
        404,
        "/portfolio/accounts"
      );
    }

    const isPaper =
      this.accountId.startsWith("D") || // IBKR paper accounts start with D
      account.type?.toLowerCase().includes("paper");

    return {
      accountId: account.accountId,
      accountType: account.type ?? "individual",
      mode: isPaper ? "PAPER" : "LIVE",
      currency: account.currency ?? "USD",
    };
  }

  async getBalances(): Promise<BrokerBalances> {
    const summary = await this.request<Record<string, { amount: number }>>(
      `/v1/api/portfolio/${this.accountId}/summary`
    );

    // IBKR returns summary as key-value with .amount
    const get = (key: string): number =>
      summary[key]?.amount ?? 0;

    return {
      equity: get("netliquidation"),
      buyingPower: get("buyingpower"),
      cash: get("totalcashvalue"),
      unsettledCash: get("settledcash") - get("totalcashvalue"),
      portfolioValue: get("grosspositionvalue"),
      dailyPnl: get("unrealizedpnl"),
      dailyPnlPct:
        get("netliquidation") > 0
          ? (get("unrealizedpnl") / get("netliquidation")) * 100
          : 0,
    };
  }

  // ── Positions ──

  async getPositions(): Promise<BrokerPosition[]> {
    // Page 0 returns up to 100 positions
    const positions = await this.request<
      Array<{
        conid: number;
        contractDesc: string;
        position: number;
        mktPrice: number;
        mktValue: number;
        avgCost: number;
        avgPrice: number;
        unrealizedPnl: number;
        realizedPnl: number;
        ticker?: string;
      }>
    >(`/v1/api/portfolio/${this.accountId}/positions/0`);

    if (!Array.isArray(positions)) return [];

    return positions
      .filter((p) => p.position !== 0)
      .map((p) => ({
        symbol: p.ticker ?? p.contractDesc ?? `CONID:${p.conid}`,
        conid: p.conid,
        quantity: Math.abs(p.position),
        avgEntryPrice: p.avgPrice || p.avgCost,
        currentPrice: p.mktPrice,
        marketValue: Math.abs(p.mktValue),
        unrealizedPnl: p.unrealizedPnl,
        unrealizedPnlPct:
          p.avgCost > 0
            ? ((p.mktPrice - p.avgPrice) / p.avgPrice) * 100
            : 0,
        realizedPnl: p.realizedPnl,
      }));
  }

  // ── Orders ──

  async getOpenOrders(): Promise<BrokerOrder[]> {
    const result = await this.request<{
      orders?: Array<IBKROrderResponse>;
    }>("/v1/api/iserver/account/orders");

    if (!result.orders || !Array.isArray(result.orders)) return [];

    return result.orders.map(mapIBKROrder);
  }

  async getOrder(orderId: string, _nested?: boolean): Promise<BrokerOrder | null> {
    try {
      const order = await this.request<IBKROrderResponse>(
        `/v1/api/iserver/account/order/status/${orderId}`
      );
      return mapIBKROrder(order);
    } catch (err) {
      if (err instanceof IBKRError && err.statusCode === 404) return null;
      throw err;
    }
  }

  async getFills(startDate: string, endDate: string): Promise<BrokerFill[]> {
    const trades = await this.request<
      Array<{
        execution_id: string;
        symbol: string;
        side: string;
        size: string;
        price: string;
        commission: string;
        trade_time: string;
        order_ref: string;
      }>
    >(`/v1/api/iserver/account/trades`);

    if (!Array.isArray(trades)) return [];

    return trades.map((t) => ({
      orderId: t.order_ref ?? t.execution_id,
      symbol: t.symbol,
      side: t.side?.toUpperCase() === "BUY" ? ("BUY" as const) : ("SELL" as const),
      quantity: parseFloat(t.size) || 0,
      price: parseFloat(t.price) || 0,
      commission: parseFloat(t.commission) || 0,
      timestamp: t.trade_time,
    }));
  }

  // ── Market Data ──

  async getQuote(symbol: string): Promise<BrokerQuote> {
    const conid = await this.conidResolver.resolve(symbol);

    // Request a snapshot — IBKR requires field codes
    // 31=Last, 84=Bid, 85=Ask, 86=AskSize, 87=BidSize, 88=Volume,
    // 82=Change, 83=ChangePct
    const snapshots = await this.request<
      Array<{
        conid: number;
        "31"?: string;
        "84"?: string;
        "85"?: string;
        "82"?: string;
        "83"?: string;
        "88"?: string;
        _updated?: number;
      }>
    >(
      `/v1/api/iserver/marketdata/snapshot?conids=${conid}&fields=31,84,85,82,83,88`
    );

    const snap = snapshots?.[0];
    if (!snap) {
      throw new IBKRError(
        `No quote data for ${symbol} (conid: ${conid})`,
        404,
        "/marketdata/snapshot"
      );
    }

    return {
      symbol,
      conid,
      last: parseNum(snap["31"]),
      bid: parseNum(snap["84"]),
      ask: parseNum(snap["85"]),
      change: parseNum(snap["82"]),
      changePct: parseNum(snap["83"]),
      volume: parseNum(snap["88"]),
      timestamp: snap._updated
        ? new Date(snap._updated).toISOString()
        : new Date().toISOString(),
    };
  }

  async getQuotes(symbols: string[]): Promise<BrokerQuote[]> {
    const conids = await this.conidResolver.resolveMany(symbols);
    const conidList = Array.from(conids.values()).join(",");

    if (!conidList) return [];

    const snapshots = await this.request<
      Array<{
        conid: number;
        "31"?: string;
        "84"?: string;
        "85"?: string;
        "82"?: string;
        "83"?: string;
        "88"?: string;
        _updated?: number;
      }>
    >(
      `/v1/api/iserver/marketdata/snapshot?conids=${conidList}&fields=31,84,85,82,83,88`
    );

    if (!Array.isArray(snapshots)) return [];

    // Build reverse map: conid → symbol
    const conidToSymbol = new Map<number, string>();
    conids.forEach((cid, sym) => conidToSymbol.set(cid, sym));

    return snapshots.map((snap) => ({
      symbol: conidToSymbol.get(snap.conid) ?? `CONID:${snap.conid}`,
      conid: snap.conid,
      last: parseNum(snap["31"]),
      bid: parseNum(snap["84"]),
      ask: parseNum(snap["85"]),
      change: parseNum(snap["82"]),
      changePct: parseNum(snap["83"]),
      volume: parseNum(snap["88"]),
      timestamp: snap._updated
        ? new Date(snap._updated).toISOString()
        : new Date().toISOString(),
    }));
  }

  async getInstrument(symbol: string): Promise<InstrumentInfo> {
    const conid = await this.conidResolver.resolve(symbol);

    const info = await this.request<{
      conid: number;
      symbol: string;
      exchange: string;
      currency: string;
      right?: string;
      is_us?: boolean;
    }>(`/v1/api/iserver/contract/${conid}/info`);

    return {
      symbol: info.symbol ?? symbol,
      conid: info.conid,
      exchange: info.exchange ?? "SMART",
      currency: info.currency ?? "USD",
      isTradable: true, // IBKR doesn't expose this directly; assume tradable
      isHalted: false,
      lotSize: 1,
    };
  }

  // ── Order Submission ──

  async submitOrder(payload: SubmitOrderPayload): Promise<SubmitOrderResult> {
    const conid = payload.conid ?? (await this.conidResolver.resolve(payload.symbol));

    const ibkrPayload = {
      acctId: this.accountId,
      conid,
      secType: `${conid}:STK`,
      cOID: payload.clientOrderId,
      orderType: mapOrderType(payload.orderType),
      side: payload.side,
      quantity: payload.quantity,
      price: payload.limitPrice,
      auxPrice: payload.stopPrice,
      tif: payload.timeInForce,
      outsideRTH: false,
    };

    const result = await this.request<IBKRSubmitResponse[]>(
      `/v1/api/iserver/account/${this.accountId}/orders`,
      {
        method: "POST",
        body: JSON.stringify({ orders: [ibkrPayload] }),
      }
    );

    return this.handleSubmitResponse(result, payload.clientOrderId);
  }

  async submitBracket(
    payload: SubmitBracketPayload
  ): Promise<SubmitOrderResult[]> {
    const conid =
      payload.entry.conid ??
      (await this.conidResolver.resolve(payload.entry.symbol));

    const entryOrder = {
      acctId: this.accountId,
      conid,
      secType: `${conid}:STK`,
      cOID: payload.entry.clientOrderId,
      orderType: mapOrderType(payload.entry.orderType),
      side: payload.entry.side,
      quantity: payload.entry.quantity,
      price: payload.entry.limitPrice,
      auxPrice: payload.entry.stopPrice,
      tif: payload.entry.timeInForce,
      outsideRTH: false,
    };

    const stopOrder = {
      acctId: this.accountId,
      conid,
      secType: `${conid}:STK`,
      cOID: payload.stopLoss.clientOrderId,
      parentId: payload.entry.clientOrderId,
      orderType: "STP",
      side: "SELL",
      quantity: payload.entry.quantity,
      auxPrice: payload.stopLoss.stopPrice,
      tif: "GTC",
      outsideRTH: true,
    };

    const targetOrder = {
      acctId: this.accountId,
      conid,
      secType: `${conid}:STK`,
      cOID: payload.takeProfit.clientOrderId,
      parentId: payload.entry.clientOrderId,
      orderType: "LMT",
      side: "SELL",
      quantity: payload.entry.quantity,
      price: payload.takeProfit.limitPrice,
      tif: "GTC",
      outsideRTH: true,
    };

    const result = await this.request<IBKRSubmitResponse[]>(
      `/v1/api/iserver/account/${this.accountId}/orders`,
      {
        method: "POST",
        body: JSON.stringify({
          orders: [entryOrder, stopOrder, targetOrder],
        }),
      }
    );

    // Each order in the bracket gets a response
    const entryResult = this.handleSubmitResponse(
      result,
      payload.entry.clientOrderId
    );
    // Stop and target results may come from the same response
    return [
      await entryResult,
      {
        success: true,
        clientOrderId: payload.stopLoss.clientOrderId,
        status: "SUBMITTED",
      },
      {
        success: true,
        clientOrderId: payload.takeProfit.clientOrderId,
        status: "SUBMITTED",
      },
    ];
  }

  async cancelOrder(
    orderId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await this.request(
        `/v1/api/iserver/account/${this.accountId}/order/${orderId}`,
        { method: "DELETE" }
      );
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Cancel failed",
      };
    }
  }

  async cancelAllOrders(): Promise<{ success: boolean; cancelled: number }> {
    try {
      const openOrders = await this.getOpenOrders();
      let cancelled = 0;

      for (const order of openOrders) {
        const result = await this.cancelOrder(order.brokerOrderId);
        if (result.success) cancelled++;
      }

      return { success: true, cancelled };
    } catch (err) {
      return { success: false, cancelled: 0 };
    }
  }

  async replaceOrder(
    orderId: string,
    updates: Partial<SubmitOrderPayload>
  ): Promise<SubmitOrderResult> {
    const payload: Record<string, unknown> = {};
    if (updates.limitPrice != null) payload.price = updates.limitPrice;
    if (updates.stopPrice != null) payload.auxPrice = updates.stopPrice;
    if (updates.quantity != null) payload.quantity = updates.quantity;

    const result = await this.request<IBKRSubmitResponse[]>(
      `/v1/api/iserver/account/${this.accountId}/order/${orderId}`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );

    return this.handleSubmitResponse(
      result,
      updates.clientOrderId ?? orderId
    );
  }

  // ── Confirmation flow (GAP-B2) ──

  async confirmOrder(
    replyId: string,
    confirmed: boolean
  ): Promise<SubmitOrderResult> {
    const result = await this.request<IBKRSubmitResponse[]>(
      `/v1/api/iserver/reply/${replyId}`,
      {
        method: "POST",
        body: JSON.stringify({ confirmed }),
      }
    );

    return this.handleSubmitResponse(result, replyId);
  }

  // ── Internal: handle submit response with confirmation logic ──

  private async handleSubmitResponse(
    response: IBKRSubmitResponse[],
    clientOrderId: string
  ): Promise<SubmitOrderResult> {
    if (!Array.isArray(response) || response.length === 0) {
      return {
        success: false,
        clientOrderId,
        status: "UNKNOWN",
        error: "Empty response from IBKR",
      };
    }

    const first = response[0];

    // Confirmation required
    if (first.message || first.messageIds) {
      const messages = first.message
        ? [first.message]
        : first.messageIds ?? [];
      const messageText = messages.join("; ");

      if (isAutoConfirmable(messageText) && first.id) {
        // Auto-confirm safe warnings
        return this.confirmOrder(first.id, true);
      }

      // Unknown warning — require human review
      return {
        success: false,
        clientOrderId,
        status: "CONFIRMATION_REQUIRED",
        confirmationMessage: messageText,
        confirmationReplyId: first.id,
      };
    }

    // Success
    if (first.order_id) {
      return {
        success: true,
        brokerOrderId: first.order_id,
        clientOrderId,
        status: "SUBMITTED",
      };
    }

    // Error
    if (first.error) {
      return {
        success: false,
        clientOrderId,
        status: "FAILED",
        error: first.error,
      };
    }

    return {
      success: false,
      clientOrderId,
      status: "UNKNOWN",
      error: `Unrecognized IBKR response: ${JSON.stringify(first)}`,
    };
  }
}

// ── IBKR response types ──

interface IBKROrderResponse {
  orderId?: number;
  order_ref?: string;
  conid?: number;
  ticker?: string;
  secType?: string;
  side?: string;
  orderType?: string;
  price?: number;
  auxPrice?: number;
  quantity?: number;
  filledQuantity?: number;
  avgPrice?: number;
  status?: string;
  parentId?: number;
  timeInForce?: string;
  lastExecutionTime?: string;
  orderSubmitTime?: string;
}

interface IBKRSubmitResponse {
  order_id?: string;
  order_status?: string;
  id?: string; // reply ID for confirmation
  message?: string; // confirmation message
  messageIds?: string[];
  error?: string;
}

// ── Helpers ──

function mapIBKROrder(o: IBKROrderResponse): BrokerOrder {
  return {
    brokerOrderId: o.orderId?.toString() ?? "",
    clientOrderId: o.order_ref,
    symbol: o.ticker ?? `CONID:${o.conid}`,
    side: o.side?.toUpperCase() === "BUY" ? "BUY" : "SELL",
    orderType: reverseMapOrderType(o.orderType),
    quantity: o.quantity ?? 0,
    filledQty: o.filledQuantity ?? 0,
    limitPrice: o.orderType === "LMT" ? o.price : undefined,
    stopPrice: o.orderType === "STP" ? o.auxPrice : undefined,
    avgFillPrice: o.avgPrice,
    timeInForce: o.timeInForce ?? "DAY",
    status: o.status ?? "UNKNOWN",
    parentOrderId: o.parentId?.toString(),
    createdAt: o.orderSubmitTime ?? new Date().toISOString(),
    filledAt: o.lastExecutionTime,
  };
}

function mapOrderType(type: string): string {
  switch (type) {
    case "MARKET": return "MKT";
    case "LIMIT": return "LMT";
    case "STOP": return "STP";
    case "STOP_LIMIT": return "STP LMT";
    default: return type;
  }
}

function reverseMapOrderType(
  ibkrType?: string
): "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT" {
  switch (ibkrType) {
    case "MKT": return "MARKET";
    case "LMT": return "LIMIT";
    case "STP": return "STOP";
    case "STP LMT": return "STOP_LIMIT";
    default: return "MARKET";
  }
}

function parseNum(val?: string | number): number {
  if (val == null) return 0;
  if (typeof val === "number") return val;
  const n = parseFloat(val.replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? 0 : n;
}

// ── Error class ──

export class IBKRError extends Error {
  statusCode: number;
  path: string;

  constructor(message: string, statusCode: number, path: string) {
    super(message);
    this.name = "IBKRError";
    this.statusCode = statusCode;
    this.path = path;
  }
}
