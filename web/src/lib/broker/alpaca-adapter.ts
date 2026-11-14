/**
 * Alpaca Broker Adapter
 *
 * Implements BrokerAdapter for Alpaca paper and live trading.
 * Uses the Alpaca Trading API v2 + Market Data API v2.
 *
 * Paper URL: https://paper-api.alpaca.markets/v2
 * Live URL:  https://api.alpaca.markets/v2
 *
 * When TRADING_MODE=PAPER, live URLs are rejected at construction time.
 * The `mode` field is derived from the URL, never hardcoded.
 *
 * Docs: https://docs.alpaca.markets/reference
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
  PortfolioHistory,
  PortfolioHistoryParams,
  AccountActivity,
  AccountActivityParams,
  MarketClock,
  MarketCalendarDay,
  CorporateAction,
  MarketMoversResult,
  MostActiveStock,
  NewsArticle,
  Bar,
  HistoricalBarsParams,
} from "./types";

const ALPACA_PAPER_HOST = "paper-api.alpaca.markets";
const ALPACA_LIVE_HOST = "api.alpaca.markets";

function deriveMode(url: string): "PAPER" | "LIVE" {
  if (url.includes(ALPACA_PAPER_HOST)) return "PAPER";
  if (url.includes(ALPACA_LIVE_HOST)) return "LIVE";
  return "PAPER"; // unknown URL treated as paper for safety
}

export class AlpacaAdapter implements BrokerAdapter {
  readonly broker = "alpaca" as const;

  private tradingUrl: string;
  private dataUrl: string;
  private keyId: string;
  private secretKey: string;
  private _mode: "PAPER" | "LIVE";

  constructor(config: {
    tradingUrl: string;
    keyId: string;
    secretKey: string;
  }) {
    this.tradingUrl = config.tradingUrl.replace(/\/$/, "");
    this.dataUrl = "https://data.alpaca.markets/v2";
    this.keyId = config.keyId;
    this.secretKey = config.secretKey;
    this._mode = deriveMode(this.tradingUrl);

    // AGENTS.md rule #3: LIVE mode is privileged. Reject live URLs
    // when TRADING_MODE is PAPER or unset.
    const envMode = process.env.TRADING_MODE ?? "PAPER";
    if (envMode === "PAPER" && this._mode === "LIVE") {
      throw new Error(
        "SAFETY: Alpaca live URL detected but TRADING_MODE=PAPER. " +
        "Set TRADING_MODE=LIVE explicitly to use live trading. " +
        "This is a safety guard per AGENTS.md rule #3."
      );
    }
  }

  // ── Internal fetch ──

  private async request<T>(
    url: string,
    options: RequestInit = {}
  ): Promise<T> {
    const res = await fetch(url, {
      ...options,
      headers: {
        "APCA-API-KEY-ID": this.keyId,
        "APCA-API-SECRET-KEY": this.secretKey,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new AlpacaError(
        `Alpaca API error ${res.status}: ${body}`,
        res.status,
        url
      );
    }

    const text = await res.text();
    if (!text) return {} as T;
    return JSON.parse(text) as T;
  }

  private async trading<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    return this.request<T>(`${this.tradingUrl}${path}`, options);
  }

  private async data<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    return this.request<T>(`${this.dataUrl}${path}`, options);
  }

  private async dataBeta<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    return this.request<T>(`https://data.alpaca.markets${path}`, options);
  }

  // ── Session ──

  async authenticate(): Promise<void> {
    // Alpaca validates on every request via headers — no session to establish
    await this.trading<AlpacaAccount>("/account");
  }

  async getSessionHealth(): Promise<SessionHealth> {
    try {
      const account = await this.trading<AlpacaAccount>("/account");
      return {
        connected: true,
        authenticated: true,
        competing: false,
        message: `Account ${account.status}`,
      };
    } catch (err) {
      return {
        connected: false,
        authenticated: false,
        competing: false,
        message: err instanceof Error ? err.message : "Connection failed",
      };
    }
  }

  // ── Account ──

  async getAccount(): Promise<BrokerAccount> {
    const account = await this.trading<AlpacaAccount>("/account");
    return {
      accountId: account.account_number,
      accountType: account.account_type ?? "individual",
      mode: this._mode,
      currency: account.currency ?? "USD",
    };
  }

  async getBalances(): Promise<BrokerBalances> {
    const account = await this.trading<AlpacaAccount>("/account");
    const equity = parseFloat(account.equity);
    const lastEquity = parseFloat(account.last_equity);
    const dailyPnl = equity - lastEquity;

    return {
      equity,
      buyingPower: parseFloat(account.buying_power),
      cash: parseFloat(account.cash),
      unsettledCash: parseFloat(account.pending_transfer_in ?? "0"),
      portfolioValue: parseFloat(account.portfolio_value),
      dailyPnl,
      dailyPnlPct: lastEquity > 0 ? (dailyPnl / lastEquity) * 100 : 0,
    };
  }

  // ── Positions ──

  async getPositions(): Promise<BrokerPosition[]> {
    const positions = await this.trading<AlpacaPosition[]>("/positions");
    if (!Array.isArray(positions)) return [];

    return positions.map((p) => ({
      symbol: p.symbol,
      quantity: Math.abs(parseInt(p.qty, 10)),
      avgEntryPrice: parseFloat(p.avg_entry_price),
      currentPrice: parseFloat(p.current_price),
      marketValue: Math.abs(parseFloat(p.market_value)),
      unrealizedPnl: parseFloat(p.unrealized_pl),
      unrealizedPnlPct: parseFloat(p.unrealized_plpc) * 100,
      realizedPnl: 0,
    }));
  }

  // ── Orders ──

  async getOpenOrders(): Promise<BrokerOrder[]> {
    const orders = await this.trading<AlpacaOrder[]>(
      "/orders?status=open&limit=100"
    );
    if (!Array.isArray(orders)) return [];
    return orders.map(mapAlpacaOrder);
  }

  async getOrder(orderId: string, nested = false): Promise<BrokerOrder | null> {
    try {
      const qs = nested ? "?nested=true" : "";
      const order = await this.trading<AlpacaOrder>(`/orders/${orderId}${qs}`);
      return mapAlpacaOrder(order);
    } catch (err) {
      if (err instanceof AlpacaError && (err.statusCode === 404 || err.statusCode === 422)) return null;
      throw err;
    }
  }

  async getFills(startDate: string, endDate: string): Promise<BrokerFill[]> {
    const orders = await this.trading<AlpacaOrder[]>(
      `/orders?status=closed&after=${startDate}&until=${endDate}&limit=500`
    );
    if (!Array.isArray(orders)) return [];

    return orders
      .filter((o) => o.filled_qty && parseFloat(o.filled_qty) > 0)
      .map((o) => ({
        orderId: o.id,
        symbol: o.symbol,
        side: o.side.toUpperCase() === "BUY" ? ("BUY" as const) : ("SELL" as const),
        quantity: parseFloat(o.filled_qty ?? "0"),
        price: parseFloat(o.filled_avg_price ?? "0"),
        commission: 0, // Alpaca is commission-free
        timestamp: o.filled_at ?? o.updated_at,
      }));
  }

  // ── Market Data ──

  async getQuote(symbol: string): Promise<BrokerQuote> {
    const snap = await this.data<AlpacaSnapshot>(
      `/stocks/${symbol.toUpperCase()}/snapshot`
    );

    const last = snap.latestTrade?.p ?? snap.minuteBar?.c ?? 0;
    const prevClose = snap.prevDailyBar?.c ?? last;
    const change = last - prevClose;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

    return {
      symbol: symbol.toUpperCase(),
      bid: snap.latestQuote?.bp ?? last,
      ask: snap.latestQuote?.ap ?? last,
      last,
      change,
      changePct,
      volume: snap.minuteBar?.v ?? snap.dailyBar?.v ?? 0,
      timestamp: snap.latestTrade?.t ?? new Date().toISOString(),
    };
  }

  async getQuotes(symbols: string[]): Promise<BrokerQuote[]> {
    if (symbols.length === 0) return [];

    const symbolList = symbols.map((s) => s.toUpperCase()).join(",");
    const snaps = await this.data<Record<string, AlpacaSnapshot>>(
      `/stocks/snapshots?symbols=${symbolList}`
    );

    return Object.entries(snaps).map(([sym, snap]) => {
      const last = snap.latestTrade?.p ?? snap.minuteBar?.c ?? 0;
      const prevClose = snap.prevDailyBar?.c ?? last;
      const change = last - prevClose;
      const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

      return {
        symbol: sym,
        bid: snap.latestQuote?.bp ?? last,
        ask: snap.latestQuote?.ap ?? last,
        last,
        change,
        changePct,
        volume: snap.minuteBar?.v ?? snap.dailyBar?.v ?? 0,
        timestamp: snap.latestTrade?.t ?? new Date().toISOString(),
      };
    });
  }

  async getInstrument(symbol: string): Promise<InstrumentInfo> {
    const asset = await this.trading<AlpacaAsset>(
      `/assets/${symbol.toUpperCase()}`
    );

    return {
      symbol: asset.symbol,
      name: asset.name,
      exchange: asset.exchange,
      currency: "USD",
      isTradable: asset.tradable,
      isHalted: asset.status === "halted",
      lotSize: 1,
    };
  }

  // ── Order Submission ──

  async submitOrder(payload: SubmitOrderPayload): Promise<SubmitOrderResult> {
    try {
      const alpacaPayload: Record<string, unknown> = {
        symbol: payload.symbol.toUpperCase(),
        side: payload.side.toLowerCase(),
        type: mapOrderTypeToAlpaca(payload.orderType),
        time_in_force: payload.timeInForce.toLowerCase(),
        client_order_id: payload.clientOrderId,
      };

      // Notional (fractional) vs quantity
      if (payload.notional != null) {
        alpacaPayload.notional = payload.notional;
      } else {
        alpacaPayload.qty = payload.quantity;
      }

      if (payload.limitPrice != null) {
        alpacaPayload.limit_price = payload.limitPrice;
      }
      if (payload.stopPrice != null) {
        alpacaPayload.stop_price = payload.stopPrice;
      }

      // Trailing stop parameters
      if (payload.trailPrice != null) {
        alpacaPayload.trail_price = String(payload.trailPrice);
      }
      if (payload.trailPercent != null) {
        alpacaPayload.trail_percent = String(payload.trailPercent);
      }

      // Extended hours
      if (payload.extendedHours) {
        alpacaPayload.extended_hours = true;
      }

      // Order class (bracket, oco, oto)
      if (payload.orderClass && payload.orderClass !== "simple") {
        alpacaPayload.order_class = payload.orderClass;
      }

      const order = await this.trading<AlpacaOrder>("/orders", {
        method: "POST",
        body: JSON.stringify(alpacaPayload),
      });

      return {
        success: true,
        brokerOrderId: order.id,
        clientOrderId: payload.clientOrderId,
        status: "ACCEPTED",
      };
    } catch (err) {
      return {
        success: false,
        clientOrderId: payload.clientOrderId,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Order submission failed",
      };
    }
  }

  async submitBracket(
    payload: SubmitBracketPayload
  ): Promise<SubmitOrderResult[]> {
    // Alpaca supports bracket orders natively via order_class: "bracket"
    try {
      const alpacaPayload = {
        symbol: payload.entry.symbol.toUpperCase(),
        qty: payload.entry.quantity,
        side: payload.entry.side.toLowerCase(),
        type: mapOrderTypeToAlpaca(payload.entry.orderType),
        time_in_force: payload.entry.timeInForce.toLowerCase(),
        order_class: "bracket",
        client_order_id: payload.entry.clientOrderId,
        limit_price: payload.entry.limitPrice,
        take_profit: {
          limit_price: payload.takeProfit.limitPrice,
        },
        stop_loss: {
          stop_price: payload.stopLoss.stopPrice,
        },
      };

      const order = await this.trading<AlpacaOrder>("/orders", {
        method: "POST",
        body: JSON.stringify(alpacaPayload),
      });

      // Alpaca returns the parent order; legs are linked automatically
      return [
        {
          success: true,
          brokerOrderId: order.id,
          clientOrderId: payload.entry.clientOrderId,
          status: "ACCEPTED",
        },
        {
          success: true,
          brokerOrderId: order.id + "-stop",
          clientOrderId: payload.stopLoss.clientOrderId,
          status: "ACCEPTED",
        },
        {
          success: true,
          brokerOrderId: order.id + "-target",
          clientOrderId: payload.takeProfit.clientOrderId,
          status: "ACCEPTED",
        },
      ];
    } catch (err) {
      const errorResult: SubmitOrderResult = {
        success: false,
        clientOrderId: payload.entry.clientOrderId,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Bracket submission failed",
      };
      return [errorResult, errorResult, errorResult];
    }
  }

  async cancelOrder(
    orderId: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      await this.trading(`/orders/${orderId}`, { method: "DELETE" });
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
      const result = await this.trading<AlpacaCancelAllResult[]>("/orders", {
        method: "DELETE",
      });
      return {
        success: true,
        cancelled: Array.isArray(result) ? result.length : 0,
      };
    } catch {
      return { success: false, cancelled: 0 };
    }
  }

  async replaceOrder(
    orderId: string,
    updates: Partial<SubmitOrderPayload>
  ): Promise<SubmitOrderResult> {
    try {
      const payload: Record<string, unknown> = {};
      if (updates.quantity != null) payload.qty = updates.quantity;
      if (updates.limitPrice != null) payload.limit_price = updates.limitPrice;
      if (updates.stopPrice != null) payload.stop_price = updates.stopPrice;
      if (updates.timeInForce != null)
        payload.time_in_force = updates.timeInForce.toLowerCase();
      if (updates.trailPrice != null || updates.trailPercent != null) {
        payload.trail = String(updates.trailPrice ?? updates.trailPercent);
      }

      const order = await this.trading<AlpacaOrder>(
        `/orders/${orderId}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      return {
        success: true,
        brokerOrderId: order.id,
        clientOrderId: updates.clientOrderId ?? orderId,
        status: "ACCEPTED",
      };
    } catch (err) {
      return {
        success: false,
        clientOrderId: updates.clientOrderId ?? orderId,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Replace failed",
      };
    }
  }

  // ── Portfolio History ──

  async getPortfolioHistory(
    params: PortfolioHistoryParams = {}
  ): Promise<PortfolioHistory> {
    const qs = new URLSearchParams();
    if (params.period) qs.set("period", params.period);
    if (params.timeframe) qs.set("timeframe", params.timeframe);
    if (params.intraday_reporting) qs.set("intraday_reporting", params.intraday_reporting);
    if (params.pnl_reset) qs.set("pnl_reset", params.pnl_reset);
    if (params.start) qs.set("start", params.start);
    if (params.end) qs.set("end", params.end);

    const query = qs.toString();
    const path = `/account/portfolio/history${query ? `?${query}` : ""}`;
    return this.trading<PortfolioHistory>(path);
  }

  // ── Account Activities ──

  async getAccountActivities(
    params: AccountActivityParams = {}
  ): Promise<AccountActivity[]> {
    const qs = new URLSearchParams();
    if (params.activity_types) qs.set("activity_types", params.activity_types);
    if (params.date) qs.set("date", params.date);
    if (params.after) qs.set("after", params.after);
    if (params.until) qs.set("until", params.until);
    if (params.direction) qs.set("direction", params.direction);
    if (params.page_size) qs.set("page_size", String(params.page_size));
    if (params.page_token) qs.set("page_token", params.page_token);

    const query = qs.toString();
    const path = `/account/activities${query ? `?${query}` : ""}`;
    const activities = await this.trading<AccountActivity[]>(path);
    return Array.isArray(activities) ? activities : [];
  }

  // ── Account Configuration ──

  async getAccountConfig(): Promise<Record<string, string>> {
    return this.trading<Record<string, string>>("/account/configurations");
  }

  async updateAccountConfig(
    config: Record<string, string>
  ): Promise<Record<string, string>> {
    return this.trading<Record<string, string>>("/account/configurations", {
      method: "PATCH",
      body: JSON.stringify(config),
    });
  }

  // ── Market Clock ──

  async getMarketClock(): Promise<MarketClock> {
    return this.trading<MarketClock>("/clock");
  }

  // ── Market Calendar ──

  async getMarketCalendar(
    start?: string,
    end?: string
  ): Promise<MarketCalendarDay[]> {
    const qs = new URLSearchParams();
    if (start) qs.set("start", start);
    if (end) qs.set("end", end);
    const query = qs.toString();
    const cal = await this.trading<MarketCalendarDay[]>(
      `/calendar${query ? `?${query}` : ""}`
    );
    return Array.isArray(cal) ? cal : [];
  }

  // ── Corporate Actions ──

  async getCorporateActions(
    symbols: string[],
    types?: string[],
    start?: string,
    end?: string
  ): Promise<CorporateAction[]> {
    const qs = new URLSearchParams();
    qs.set("symbols", symbols.join(","));
    if (types?.length) qs.set("types", types.join(","));
    if (start) qs.set("date_from", start);
    if (end) qs.set("date_to", end);

    const result = await this.dataBeta<Record<string, CorporateAction[]>>(
      `/v1beta1/corporate-actions?${qs.toString()}`
    );

    // Flatten the keyed result (keys are CA types: "reverse_splits", "dividends", etc.)
    const all: CorporateAction[] = [];
    for (const caList of Object.values(result)) {
      if (Array.isArray(caList)) all.push(...caList);
    }
    return all;
  }

  // ── Market Movers ──

  async getMarketMovers(
    marketType: string = "stocks"
  ): Promise<MarketMoversResult> {
    const result = await this.dataBeta<{
      gainers: AlpacaMover[];
      losers: AlpacaMover[];
      last_updated: string;
    }>(`/v1beta1/screener/${marketType}/movers?top=20`);

    const mapMover = (m: AlpacaMover) => ({
      symbol: m.symbol,
      price: parseFloat(m.price),
      change: parseFloat(m.change),
      percent_change: parseFloat(m.percent_change),
      trade_count: m.trade_count,
      volume: m.volume,
    });

    return {
      gainers: (result.gainers ?? []).map(mapMover),
      losers: (result.losers ?? []).map(mapMover),
      last_updated: result.last_updated ?? new Date().toISOString(),
    };
  }

  // ── Most Active Stocks ──

  async getMostActiveStocks(
    by: "volume" | "trades" = "volume",
    top: number = 20
  ): Promise<MostActiveStock[]> {
    const result = await this.dataBeta<{
      most_actives: Array<{
        symbol: string;
        volume: number;
        trade_count: number;
      }>;
    }>(`/v1beta1/screener/stocks/most-actives?by=${by}&top=${top}`);

    return (result.most_actives ?? []).map((a) => ({
      symbol: a.symbol,
      volume: a.volume,
      trade_count: a.trade_count,
    }));
  }

  // ── News ──

  async getNews(
    params: {
      symbols?: string;
      start?: string;
      end?: string;
      limit?: number;
    } = {}
  ): Promise<NewsArticle[]> {
    const qs = new URLSearchParams();
    if (params.symbols) qs.set("symbols", params.symbols);
    if (params.start) qs.set("start", params.start);
    if (params.end) qs.set("end", params.end);
    if (params.limit) qs.set("limit", String(params.limit));
    qs.set("sort", "desc");

    const query = qs.toString();
    const result = await this.dataBeta<{ news: NewsArticle[] }>(
      `/v1beta1/news${query ? `?${query}` : ""}`
    );
    return result.news ?? [];
  }

  // ── Historical Bars ──

  async getHistoricalBars(
    symbol: string,
    params: HistoricalBarsParams
  ): Promise<Bar[]> {
    const qs = new URLSearchParams();
    qs.set("timeframe", params.timeframe);
    if (params.start) qs.set("start", params.start);
    if (params.end) qs.set("end", params.end);
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.feed) qs.set("feed", params.feed);
    if (params.sort) qs.set("sort", params.sort);

    const result = await this.data<{ bars: Bar[]; next_page_token?: string }>(
      `/stocks/${symbol.toUpperCase()}/bars?${qs.toString()}`
    );
    return result.bars ?? [];
  }

  // ── Order by Client Order ID ──

  async getOrderByClientId(clientOrderId: string): Promise<BrokerOrder | null> {
    try {
      const order = await this.trading<AlpacaOrder>(
        `/orders:by_client_order_id?client_order_id=${encodeURIComponent(clientOrderId)}`
      );
      return mapAlpacaOrder(order);
    } catch (err) {
      if (err instanceof AlpacaError && err.statusCode === 404) return null;
      throw err;
    }
  }

  // ── Close Position ──

  async closePosition(
    symbol: string,
    qty?: number,
    percentage?: number
  ): Promise<SubmitOrderResult> {
    try {
      const qs = new URLSearchParams();
      if (qty != null) qs.set("qty", String(qty));
      else if (percentage != null) qs.set("percentage", String(percentage));

      const query = qs.toString();
      const order = await this.trading<AlpacaOrder>(
        `/positions/${symbol.toUpperCase()}${query ? `?${query}` : ""}`,
        { method: "DELETE" }
      );

      return {
        success: true,
        brokerOrderId: order.id,
        clientOrderId: order.client_order_id ?? symbol,
        status: "ACCEPTED",
      };
    } catch (err) {
      return {
        success: false,
        clientOrderId: symbol,
        status: "FAILED",
        error: err instanceof Error ? err.message : "Close position failed",
      };
    }
  }

  // ── Close All Positions ──

  async closeAllPositions(
    cancelOrders: boolean = true
  ): Promise<Array<{ symbol: string; success: boolean; orderId?: string }>> {
    const qs = new URLSearchParams();
    if (cancelOrders) qs.set("cancel_orders", "true");

    const results = await this.trading<
      Array<{ symbol: string; status: number; body?: { id?: string } }>
    >(`/positions?${qs.toString()}`, { method: "DELETE" });

    if (!Array.isArray(results)) return [];

    return results.map((r) => ({
      symbol: r.symbol,
      success: r.status === 200,
      orderId: r.body?.id,
    }));
  }

  // ── WebSocket URL helper ──

  get streamUrl(): string {
    return this._mode === "PAPER"
      ? "wss://paper-api.alpaca.markets/stream"
      : "wss://api.alpaca.markets/stream";
  }

  get credentials(): { keyId: string; secretKey: string } {
    return { keyId: this.keyId, secretKey: this.secretKey };
  }
}

// ── Alpaca response types ──

interface AlpacaAccount {
  id: string;
  account_number: string;
  status: string;
  account_type?: string;
  currency?: string;
  equity: string;
  last_equity: string;
  buying_power: string;
  cash: string;
  portfolio_value: string;
  pending_transfer_in?: string;
}

interface AlpacaPosition {
  asset_id: string;
  symbol: string;
  qty: string;
  avg_entry_price: string;
  current_price: string;
  market_value: string;
  unrealized_pl: string;
  unrealized_plpc: string;
  side: string;
}

interface AlpacaOrder {
  id: string;
  client_order_id?: string;
  symbol: string;
  side: string;
  type: string;
  qty?: string;
  filled_qty?: string;
  limit_price?: string;
  stop_price?: string;
  filled_avg_price?: string;
  trail_price?: string;
  trail_percent?: string;
  hwm?: string;
  time_in_force: string;
  status: string;
  created_at: string;
  updated_at: string;
  filled_at?: string;
  expired_at?: string;
  canceled_at?: string;
  extended_hours?: boolean;
  order_class?: string;
  legs?: AlpacaOrder[];
}

interface AlpacaAsset {
  id: string;
  symbol: string;
  name: string;
  exchange: string;
  status: string;
  tradable: boolean;
}

interface AlpacaSnapshot {
  latestTrade?: { t: string; p: number; s: number };
  latestQuote?: { t: string; bp: number; ap: number; bs: number; as: number };
  minuteBar?: { t: string; o: number; h: number; l: number; c: number; v: number };
  dailyBar?: { t: string; o: number; h: number; l: number; c: number; v: number };
  prevDailyBar?: { t: string; o: number; h: number; l: number; c: number; v: number };
}

interface AlpacaCancelAllResult {
  id: string;
  status: number;
}

interface AlpacaMover {
  symbol: string;
  price: string;
  change: string;
  percent_change: string;
  trade_count?: number;
  volume?: number;
}

// ── Helpers ──

function mapAlpacaOrder(o: AlpacaOrder): BrokerOrder {
  return {
    brokerOrderId: o.id,
    clientOrderId: o.client_order_id,
    symbol: o.symbol,
    side: o.side.toUpperCase() === "BUY" ? "BUY" : "SELL",
    orderType: reverseMapOrderType(o.type),
    quantity: parseInt(o.qty ?? "0", 10),
    filledQty: parseInt(o.filled_qty ?? "0", 10),
    limitPrice: o.limit_price ? parseFloat(o.limit_price) : undefined,
    stopPrice: o.stop_price ? parseFloat(o.stop_price) : undefined,
    avgFillPrice: o.filled_avg_price
      ? parseFloat(o.filled_avg_price)
      : undefined,
    trailPrice: o.trail_price ? parseFloat(o.trail_price) : undefined,
    trailPercent: o.trail_percent ? parseFloat(o.trail_percent) : undefined,
    hwm: o.hwm ? parseFloat(o.hwm) : undefined,
    timeInForce: o.time_in_force.toUpperCase(),
    status: mapAlpacaStatus(o.status),
    orderClass: o.order_class,
    parentOrderId: undefined,
    legs: o.legs?.map(mapAlpacaOrder),
    createdAt: o.created_at,
    filledAt: o.filled_at,
    expiredAt: o.expired_at ?? undefined,
    canceledAt: o.canceled_at ?? undefined,
    extendedHours: o.extended_hours,
  };
}

function mapOrderTypeToAlpaca(type: string): string {
  switch (type) {
    case "MARKET": return "market";
    case "LIMIT": return "limit";
    case "STOP": return "stop";
    case "STOP_LIMIT": return "stop_limit";
    case "TRAILING_STOP": return "trailing_stop";
    default: return type.toLowerCase();
  }
}

function reverseMapOrderType(
  alpacaType: string
): "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT" | "TRAILING_STOP" {
  switch (alpacaType) {
    case "market": return "MARKET";
    case "limit": return "LIMIT";
    case "stop": return "STOP";
    case "stop_limit": return "STOP_LIMIT";
    case "trailing_stop": return "TRAILING_STOP";
    default: return "MARKET";
  }
}

function mapAlpacaStatus(status: string): string {
  switch (status) {
    case "new":
    case "accepted": return "ACCEPTED";
    case "partially_filled": return "PARTIALLY_FILLED";
    case "filled": return "FILLED";
    case "canceled": return "CANCELED";
    case "expired": return "EXPIRED";
    case "rejected": return "REJECTED";
    case "pending_new":
    case "accepted_for_bidding": return "PENDING_NEW";
    case "held": return "HELD";
    default: return "UNKNOWN";
  }
}

export class AlpacaError extends Error {
  statusCode: number;
  url: string;

  constructor(message: string, statusCode: number, url: string) {
    super(message);
    this.name = "AlpacaError";
    this.statusCode = statusCode;
    this.url = url;
  }
}
