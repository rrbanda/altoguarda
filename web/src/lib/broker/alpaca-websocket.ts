/**
 * Alpaca WebSocket Client — Trade Updates Stream
 *
 * Connects to wss://paper-api.alpaca.markets/stream (or live equivalent)
 * and receives real-time trade_updates events: fill, partial_fill, canceled,
 * rejected, expired, replaced, new, done_for_day, etc.
 *
 * Features:
 *   - Auto-reconnect with exponential backoff (1s → 30s max)
 *   - Authentication via APCA-API-KEY-ID / APCA-API-SECRET-KEY
 *   - Typed event handler registration
 *   - Heartbeat / connection health tracking
 *   - Safe shutdown
 *
 * Usage:
 *   const ws = new AlpacaWebSocket({ streamUrl, keyId, secretKey });
 *   ws.onTradeUpdate((update) => { ... });
 *   ws.connect();
 *   // later: ws.disconnect();
 */

import type { BrokerOrder, TradeUpdate, TradeUpdateHandler } from "./types";

interface AlpacaWebSocketConfig {
  streamUrl: string;
  keyId: string;
  secretKey: string;
}

type ConnectionState = "disconnected" | "connecting" | "authenticating" | "connected" | "reconnecting";

interface AlpacaStreamMessage {
  stream?: string;
  data?: {
    status?: string;
    action?: string;
    event?: string;
    streams?: string[];
    execution_id?: string;
    order?: Record<string, unknown>;
    timestamp?: string;
    price?: string;
    qty?: string;
    position_qty?: string;
    error_message?: string;
  };
  action?: string;
}

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 30000;
const RECONNECT_MULTIPLIER = 2;

export class AlpacaWebSocket {
  private config: AlpacaWebSocketConfig;
  private ws: WebSocket | null = null;
  private state: ConnectionState = "disconnected";
  private handlers: Set<TradeUpdateHandler> = new Set();
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldReconnect = true;
  private lastMessageAt: number = 0;

  constructor(config: AlpacaWebSocketConfig) {
    this.config = config;
  }

  get connectionState(): ConnectionState {
    return this.state;
  }

  get lastActivity(): number {
    return this.lastMessageAt;
  }

  onTradeUpdate(handler: TradeUpdateHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  connect(): void {
    if (this.state === "connected" || this.state === "connecting") return;
    this.shouldReconnect = true;
    this.doConnect();
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }
    this.state = "disconnected";
    console.log("[alpaca-ws] Disconnected");
  }

  private doConnect(): void {
    this.state = "connecting";
    console.log(`[alpaca-ws] Connecting to ${this.config.streamUrl}...`);

    try {
      this.ws = new WebSocket(this.config.streamUrl);

      this.ws.onopen = () => {
        console.log("[alpaca-ws] Connected, authenticating...");
        this.state = "authenticating";
        this.send({
          action: "auth",
          key: this.config.keyId,
          secret: this.config.secretKey,
        });
      };

      this.ws.onmessage = (event: MessageEvent) => {
        this.lastMessageAt = Date.now();
        this.handleMessage(event.data);
      };

      this.ws.onerror = (event: Event) => {
        console.error("[alpaca-ws] WebSocket error:", event);
      };

      this.ws.onclose = (event: CloseEvent) => {
        console.log(`[alpaca-ws] Connection closed: code=${event.code} reason=${event.reason}`);
        this.ws = null;

        if (this.shouldReconnect && event.code !== 1000) {
          this.scheduleReconnect();
        } else {
          this.state = "disconnected";
        }
      };
    } catch (err) {
      console.error("[alpaca-ws] Failed to create WebSocket:", err);
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    }
  }

  private handleMessage(raw: unknown): void {
    let msg: AlpacaStreamMessage;
    try {
      // Alpaca paper stream uses binary frames (ArrayBuffer)
      if (raw instanceof ArrayBuffer) {
        const text = new TextDecoder().decode(raw);
        msg = JSON.parse(text);
      } else if (typeof raw === "string") {
        msg = JSON.parse(raw);
      } else {
        // Blob or other — convert to text
        return;
      }
    } catch {
      console.warn("[alpaca-ws] Failed to parse message");
      return;
    }

    // Authorization response
    if (msg.stream === "authorization") {
      if (msg.data?.status === "authorized") {
        console.log("[alpaca-ws] Authenticated, subscribing to trade_updates...");
        this.state = "connected";
        this.reconnectAttempt = 0;
        this.send({
          action: "listen",
          data: { streams: ["trade_updates"] },
        });
      } else {
        console.error("[alpaca-ws] Authentication failed:", msg.data?.status);
        this.shouldReconnect = false;
        this.ws?.close(4001, "Auth failed");
      }
      return;
    }

    // Listen acknowledgement
    if (msg.stream === "listening") {
      console.log("[alpaca-ws] Subscribed to streams:", msg.data?.streams);
      return;
    }

    // Trade update event
    if (msg.stream === "trade_updates" && msg.data) {
      const update = this.parseTradeUpdate(msg.data);
      if (update) {
        for (const handler of this.handlers) {
          try {
            handler(update);
          } catch (err) {
            console.error("[alpaca-ws] Handler error:", err);
          }
        }
      }
      return;
    }

    // Error
    if (msg.action === "error") {
      console.error("[alpaca-ws] Stream error:", msg.data?.error_message);
      return;
    }
  }

  private parseTradeUpdate(data: NonNullable<AlpacaStreamMessage["data"]>): TradeUpdate | null {
    if (!data.event || !data.order) return null;

    const o = data.order as Record<string, string | undefined>;
    const order: BrokerOrder = {
      brokerOrderId: o.id ?? "",
      clientOrderId: o.client_order_id,
      symbol: o.symbol ?? "",
      side: (o.side ?? "").toUpperCase() === "BUY" ? "BUY" : "SELL",
      orderType: (() => {
        switch (o.type) {
          case "market": return "MARKET" as const;
          case "limit": return "LIMIT" as const;
          case "stop": return "STOP" as const;
          case "stop_limit": return "STOP_LIMIT" as const;
          case "trailing_stop": return "TRAILING_STOP" as const;
          default: return "MARKET" as const;
        }
      })(),
      quantity: parseInt(o.qty ?? "0", 10),
      filledQty: parseInt(o.filled_qty ?? "0", 10),
      limitPrice: o.limit_price ? parseFloat(o.limit_price) : undefined,
      stopPrice: o.stop_price ? parseFloat(o.stop_price) : undefined,
      avgFillPrice: o.filled_avg_price ? parseFloat(o.filled_avg_price) : undefined,
      trailPrice: o.trail_price ? parseFloat(o.trail_price) : undefined,
      trailPercent: o.trail_percent ? parseFloat(o.trail_percent) : undefined,
      hwm: o.hwm ? parseFloat(o.hwm) : undefined,
      timeInForce: (o.time_in_force ?? "").toUpperCase(),
      status: o.status ?? "",
      orderClass: o.order_class,
      createdAt: o.created_at ?? "",
      filledAt: o.filled_at ?? undefined,
      extendedHours: o.extended_hours === "true",
    };

    return {
      event: data.event,
      execution_id: data.execution_id,
      order,
      timestamp: data.timestamp,
      price: data.price,
      qty: data.qty,
      position_qty: data.position_qty,
    };
  }

  private scheduleReconnect(): void {
    this.state = "reconnecting";
    const delay = Math.min(
      RECONNECT_BASE_MS * Math.pow(RECONNECT_MULTIPLIER, this.reconnectAttempt),
      RECONNECT_MAX_MS
    );
    this.reconnectAttempt++;
    console.log(`[alpaca-ws] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempt})...`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.doConnect();
    }, delay);
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }
}

// ── Singleton factory ──

let wsInstance: AlpacaWebSocket | null = null;

export function getAlpacaWebSocket(): AlpacaWebSocket | null {
  if (wsInstance) return wsInstance;

  const keyId = process.env.ALPACA_KEY_ID;
  const secretKey = process.env.ALPACA_SECRET_KEY;
  const tradingUrl = process.env.ALPACA_TRADING_URL ?? "https://paper-api.alpaca.markets/v2";

  if (!keyId || !secretKey) return null;

  const isPaper = tradingUrl.includes("paper-api");
  const streamUrl = isPaper
    ? "wss://paper-api.alpaca.markets/stream"
    : "wss://api.alpaca.markets/stream";

  wsInstance = new AlpacaWebSocket({ streamUrl, keyId, secretKey });
  return wsInstance;
}
