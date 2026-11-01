/**
 * Broker Adapter Interface
 *
 * Common contract that the execution gateway, risk engine, and
 * reconciliation services use to interact with any supported broker.
 *
 * See: docs/03-contracts/broker-adapter.md
 */

// ── Types ──

export interface BrokerAccount {
  accountId: string;
  accountType: string; // individual, joint, ira, etc.
  mode: "PAPER" | "LIVE";
  currency: string;
}

export interface BrokerBalances {
  equity: number;
  buyingPower: number;
  cash: number;
  unsettledCash: number;
  portfolioValue: number;
  dailyPnl: number;
  dailyPnlPct: number;
}

export interface BrokerPosition {
  symbol: string;
  conid?: number; // IBKR contract ID
  quantity: number;
  avgEntryPrice: number;
  currentPrice: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
}

export interface BrokerOrder {
  brokerOrderId: string;
  clientOrderId?: string;
  symbol: string;
  side: "BUY" | "SELL";
  orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  quantity: number;
  filledQty: number;
  limitPrice?: number;
  stopPrice?: number;
  avgFillPrice?: number;
  timeInForce: string;
  status: string; // broker-native status
  parentOrderId?: string;
  createdAt: string;
  filledAt?: string;
}

export interface BrokerQuote {
  symbol: string;
  conid?: number;
  bid: number;
  ask: number;
  last: number;
  change: number;
  changePct: number;
  volume: number;
  timestamp: string;
}

export interface BrokerFill {
  orderId: string;
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  price: number;
  commission: number;
  timestamp: string;
}

export interface SubmitOrderPayload {
  symbol: string;
  conid?: number; // required for IBKR
  side: "BUY" | "SELL";
  orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce: string;
  clientOrderId: string; // ar-{proposalId}-{timestamp}
}

export interface SubmitBracketPayload {
  entry: SubmitOrderPayload;
  stopLoss: Omit<SubmitOrderPayload, "clientOrderId"> & {
    clientOrderId: string;
  };
  takeProfit: Omit<SubmitOrderPayload, "clientOrderId"> & {
    clientOrderId: string;
  };
}

export interface SubmitOrderResult {
  success: boolean;
  brokerOrderId?: string;
  clientOrderId: string;
  status: "SUBMITTED" | "FAILED" | "UNKNOWN" | "CONFIRMATION_REQUIRED";
  confirmationMessage?: string;
  confirmationReplyId?: string;
  error?: string;
}

export interface InstrumentInfo {
  symbol: string;
  conid?: number;
  exchange: string;
  currency: string;
  isTradable: boolean;
  isHalted: boolean;
  lotSize: number;
}

export interface SessionHealth {
  connected: boolean;
  authenticated: boolean;
  competing: boolean; // another session is competing
  message?: string;
}

// ── Interface ──

export interface BrokerAdapter {
  readonly broker: "ibkr" | "schwab" | "alpaca";

  // Session
  authenticate(): Promise<void>;
  getSessionHealth(): Promise<SessionHealth>;

  // Read — account
  getAccount(): Promise<BrokerAccount>;
  getBalances(): Promise<BrokerBalances>;
  getPositions(): Promise<BrokerPosition[]>;

  // Read — orders
  getOpenOrders(): Promise<BrokerOrder[]>;
  getOrder(orderId: string): Promise<BrokerOrder | null>;
  getFills(startDate: string, endDate: string): Promise<BrokerFill[]>;

  // Read — market data
  getQuote(symbol: string): Promise<BrokerQuote>;
  getQuotes(symbols: string[]): Promise<BrokerQuote[]>;
  getInstrument(symbol: string): Promise<InstrumentInfo>;

  // Write — orders (execution gateway only)
  submitOrder(payload: SubmitOrderPayload): Promise<SubmitOrderResult>;
  submitBracket(payload: SubmitBracketPayload): Promise<SubmitOrderResult[]>;
  cancelOrder(orderId: string): Promise<{ success: boolean; error?: string }>;
  cancelAllOrders(): Promise<{ success: boolean; cancelled: number }>;
  replaceOrder(
    orderId: string,
    updates: Partial<SubmitOrderPayload>
  ): Promise<SubmitOrderResult>;

  // Confirmation (IBKR-specific, no-op for others)
  confirmOrder?(replyId: string, confirmed: boolean): Promise<SubmitOrderResult>;
}
