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
  orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT" | "TRAILING_STOP";
  quantity: number;
  filledQty: number;
  limitPrice?: number;
  stopPrice?: number;
  avgFillPrice?: number;
  trailPrice?: number;
  trailPercent?: number;
  hwm?: number; // high water mark for trailing stop
  timeInForce: string;
  status: string; // broker-native status
  parentOrderId?: string;
  orderClass?: string;
  legs?: BrokerOrder[];
  createdAt: string;
  filledAt?: string;
  expiredAt?: string;
  canceledAt?: string;
  extendedHours?: boolean;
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

// ── Portfolio History ──

export interface PortfolioHistoryParams {
  period?: string; // 1D, 1W, 1M, 3M, 6M, 1A, 5A, max
  timeframe?: string; // 1Min, 5Min, 15Min, 1H, 1D
  intraday_reporting?: "market_hours" | "extended_hours" | "continuous";
  pnl_reset?: "per_day" | "no_reset";
  start?: string; // RFC 3339
  end?: string;
}

export interface PortfolioHistory {
  timestamp: number[];
  equity: number[];
  profit_loss: number[];
  profit_loss_pct: number[];
  base_value: number;
  base_value_asof?: string;
  timeframe: string;
}

// ── Account Activities ──

export interface AccountActivity {
  id: string;
  activity_type: string;
  symbol?: string;
  date?: string;
  net_amount?: string;
  qty?: string;
  price?: string;
  per_share_amount?: string;
  side?: string;
  transaction_time?: string;
  order_id?: string;
  type?: string; // fill | partial_fill
  cum_qty?: string;
  leaves_qty?: string;
  description?: string;
}

export interface AccountActivityParams {
  activity_types?: string; // comma-separated: FILL,DIV,SSP,etc.
  date?: string;
  after?: string;
  until?: string;
  direction?: "asc" | "desc";
  page_size?: number;
  page_token?: string;
}

// ── Market Clock ──

export interface MarketClock {
  timestamp: string;
  is_open: boolean;
  next_open: string;
  next_close: string;
}

// ── Market Calendar ──

export interface MarketCalendarDay {
  date: string;
  open: string;
  close: string;
  settlement_date?: string;
}

// ── Corporate Actions ──

export interface CorporateAction {
  id: string;
  corporate_actions_type: string;
  sub_type?: string;
  symbol: string;
  ca_sub_type?: string;
  initiating_symbol?: string;
  initiating_original_cusip?: string;
  target_symbol?: string;
  target_original_cusip?: string;
  declaration_date?: string;
  ex_date?: string;
  record_date?: string;
  payable_date?: string;
  cash?: string;
  old_rate?: string;
  new_rate?: string;
  description?: string;
}

// ── Market Movers / Screener ──

export interface MarketMover {
  symbol: string;
  price: number;
  change: number;
  percent_change: number;
  trade_count?: number;
  volume?: number;
}

export interface MarketMoversResult {
  gainers: MarketMover[];
  losers: MarketMover[];
  last_updated: string;
}

export interface MostActiveStock {
  symbol: string;
  volume: number;
  trade_count: number;
}

// ── News ──

export interface NewsArticle {
  id: number;
  headline: string;
  summary: string;
  author: string;
  source: string;
  url: string;
  symbols: string[];
  images: Array<{ size: string; url: string }>;
  created_at: string;
  updated_at: string;
}

// ── Historical Bars ──

export interface Bar {
  t: string; // timestamp
  o: number; // open
  h: number; // high
  l: number; // low
  c: number; // close
  v: number; // volume
  n?: number; // trade count
  vw?: number; // VWAP
}

export interface HistoricalBarsParams {
  timeframe: string; // 1Min, 5Min, 15Min, 1H, 1D, 1W, 1M
  start?: string;
  end?: string;
  limit?: number;
  feed?: "iex" | "sip";
  sort?: "asc" | "desc";
}

// ── WebSocket Trade Updates ──

export interface TradeUpdate {
  event: string; // new, fill, partial_fill, canceled, expired, rejected, replaced, etc.
  execution_id?: string;
  order: BrokerOrder;
  timestamp?: string;
  price?: string;
  qty?: string;
  position_qty?: string;
}

export type TradeUpdateHandler = (update: TradeUpdate) => void;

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
  orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT" | "TRAILING_STOP";
  quantity: number;
  notional?: number; // dollar amount for fractional orders (mutually exclusive with quantity)
  limitPrice?: number;
  stopPrice?: number;
  trailPrice?: number; // dollar offset from HWM for trailing stop
  trailPercent?: number; // percent offset from HWM for trailing stop
  timeInForce: string;
  extendedHours?: boolean; // allow pre/post-market execution
  clientOrderId: string; // ar-{proposalId}-{timestamp}
  orderClass?: "simple" | "bracket" | "oco" | "oto";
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
  name?: string;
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
  getPortfolioHistory?(params?: PortfolioHistoryParams): Promise<PortfolioHistory>;
  getAccountActivities?(params?: AccountActivityParams): Promise<AccountActivity[]>;
  getAccountConfig?(): Promise<Record<string, string>>;
  updateAccountConfig?(config: Record<string, string>): Promise<Record<string, string>>;

  // Read — orders
  getOpenOrders(): Promise<BrokerOrder[]>;
  getOrder(orderId: string, nested?: boolean): Promise<BrokerOrder | null>;
  getOrderByClientId?(clientOrderId: string): Promise<BrokerOrder | null>;
  getFills(startDate: string, endDate: string): Promise<BrokerFill[]>;

  // Read — market data
  getQuote(symbol: string): Promise<BrokerQuote>;
  getQuotes(symbols: string[]): Promise<BrokerQuote[]>;
  getInstrument(symbol: string): Promise<InstrumentInfo>;
  getHistoricalBars?(symbol: string, params: HistoricalBarsParams): Promise<Bar[]>;

  // Read — market info
  getMarketClock?(): Promise<MarketClock>;
  getMarketCalendar?(start?: string, end?: string): Promise<MarketCalendarDay[]>;
  getCorporateActions?(symbols: string[], types?: string[], start?: string, end?: string): Promise<CorporateAction[]>;
  getMarketMovers?(marketType?: string): Promise<MarketMoversResult>;
  getMostActiveStocks?(by?: "volume" | "trades", top?: number): Promise<MostActiveStock[]>;
  getNews?(params?: { symbols?: string; start?: string; end?: string; limit?: number }): Promise<NewsArticle[]>;

  // Write — orders (execution gateway only)
  submitOrder(payload: SubmitOrderPayload): Promise<SubmitOrderResult>;
  submitBracket(payload: SubmitBracketPayload): Promise<SubmitOrderResult[]>;
  cancelOrder(orderId: string): Promise<{ success: boolean; error?: string }>;
  cancelAllOrders(): Promise<{ success: boolean; cancelled: number }>;
  replaceOrder(
    orderId: string,
    updates: Partial<SubmitOrderPayload>
  ): Promise<SubmitOrderResult>;

  // Positions — direct close
  closePosition?(symbol: string, qty?: number, percentage?: number): Promise<SubmitOrderResult>;
  closeAllPositions?(cancelOrders?: boolean): Promise<Array<{ symbol: string; success: boolean; orderId?: string }>>;

  // Confirmation (IBKR-specific, no-op for others)
  confirmOrder?(replyId: string, confirmed: boolean): Promise<SubmitOrderResult>;
}
