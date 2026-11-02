/**
 * Shared in-memory event bus for analysis streaming.
 *
 * The trigger route calls Hermes with stream:true and pushes parsed
 * events here. The SSE stream route subscribes and relays events to
 * the browser. This ensures a single Hermes call per analysis.
 */

/* ── Phase Classification ──────────────────────────────── */

export type PhaseKey = "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk";

export function classifyPhase(toolName: string, preview: string): PhaseKey | null {
  const t = toolName.toLowerCase();
  const p = preview.toLowerCase();

  // Technical — MCP tools: get_tv_analysis, analyze_technicals, generate_chart, get_historical_data
  if (
    t.includes("chart") || t.includes("rsi") || t.includes("macd") ||
    t.includes("volume") || t.includes("trend") || t.includes("sma") ||
    t.includes("ema") || t.includes("bollinger") || t.includes("atr") ||
    t.includes("technical") || t.includes("candle") ||
    t.includes("moving_average") || t.includes("indicator") ||
    t.includes("tv_analysis") || t.includes("analyze_technical") ||
    t.includes("generate_chart") || t.includes("historical_data") ||
    t.includes("get_historical") || t.includes("price_action") ||
    p.includes("technical") || p.includes("relative strength") ||
    p.includes("moving average") || p.includes("support") || p.includes("resistance") ||
    p.includes("chart") || p.includes("trend") || p.includes("rsi") ||
    p.includes("macd") || p.includes("volume analysis") || p.includes("price action") ||
    p.includes("technical analyst") || p.includes("phase 1")
  ) return "technical";

  // Fundamental — MCP tools: get_fundamentals, get_financial_statements, get_ratios
  if (
    t.includes("earning") || t.includes("revenue") || t.includes("balance") ||
    t.includes("financial") || t.includes("valuation") || t.includes("pe_ratio") ||
    t.includes("fundamentals") || t.includes("income") || t.includes("cash_flow") ||
    t.includes("balance_sheet") || t.includes("ratio") || t.includes("growth") ||
    t.includes("get_fundamentals") || t.includes("financial_statement") ||
    t.includes("get_ratios") || t.includes("stock_fundamental") ||
    p.includes("fundamental") || p.includes("margin") || p.includes("eps") ||
    p.includes("revenue") || p.includes("earnings") || p.includes("balance sheet") ||
    p.includes("income statement") || p.includes("cash flow") || p.includes("p/e") ||
    p.includes("valuation") || p.includes("financial") ||
    p.includes("fundamental analyst") || p.includes("phase 2")
  ) return "fundamental";

  // Sentiment — MCP tools: get_sentiment, get_options_flow, get_short_interest
  if (
    t.includes("sentiment") || t.includes("options") || t.includes("put_call") ||
    t.includes("short_interest") || t.includes("social") || t.includes("reddit") ||
    t.includes("fear") || t.includes("greed") || t.includes("analyst_rating") ||
    t.includes("get_sentiment") || t.includes("options_flow") ||
    p.includes("sentiment") || p.includes("options flow") || p.includes("put/call") ||
    p.includes("short interest") || p.includes("social media") || p.includes("analyst") ||
    p.includes("sentiment analyst") || p.includes("phase 3")
  ) return "sentiment";

  // News — MCP tools: get_news, get_sec_filings, search_news
  if (
    t.includes("news") || t.includes("sec") || t.includes("filing") ||
    t.includes("catalyst") || t.includes("headline") || t.includes("article") ||
    t.includes("press") || t.includes("announcement") ||
    t.includes("get_news") || t.includes("search_news") || t.includes("sec_filing") ||
    p.includes("news") || p.includes("headline") || p.includes("filing") ||
    p.includes("sec") || p.includes("catalyst") || p.includes("press release") ||
    p.includes("article") || p.includes("announcement") ||
    p.includes("news analyst") || p.includes("phase 4")
  ) return "news";

  // Debate
  if (
    t.includes("debate") || t.includes("bull") || t.includes("bear") ||
    t.includes("synthesis") || t.includes("adversarial") ||
    p.includes("bull") || p.includes("bear") || p.includes("debate") ||
    p.includes("synthesis") || p.includes("adversarial") || p.includes("counter") ||
    p.includes("phase 5")
  ) return "debate";

  // Risk
  if (
    t.includes("risk") || t.includes("position_size") || t.includes("stop_loss") ||
    t.includes("drawdown") || t.includes("portfolio") ||
    p.includes("risk") || p.includes("aggressive") || p.includes("conservative") ||
    p.includes("position size") || p.includes("drawdown") || p.includes("stop loss") ||
    p.includes("risk/reward") || p.includes("phase 6")
  ) return "risk";

  return null;
}

export function inferPhaseFromText(text: string): PhaseKey | null {
  const t = text.toLowerCase();

  // Use word boundaries and multiple markers for stronger matching
  if (t.includes("technical analysis") || t.includes("chart pattern") || t.includes("price action")) return "technical";
  if (t.includes("fundamental analysis") || t.includes("financial statements") || t.includes("valuation analysis")) return "fundamental";
  if (t.includes("sentiment analysis") || t.includes("options flow") || t.includes("market sentiment")) return "sentiment";
  if (t.includes("news analysis") || t.includes("recent news") || t.includes("catalyst analysis") || t.includes("sec filing")) return "news";
  if (t.includes("bull case") || t.includes("bear case") || t.includes("bull/bear") || t.includes("adversarial debate")) return "debate";
  if (t.includes("risk assessment") || t.includes("position sizing") || t.includes("risk panel") || t.includes("risk/reward")) return "risk";

  // Subagent patterns — Hermes reports subagent delegation
  if (t.includes("technical analyst") || t.includes("technical perspective")) return "technical";
  if (t.includes("fundamental analyst") || t.includes("fundamental perspective")) return "fundamental";
  if (t.includes("sentiment analyst") || t.includes("sentiment perspective")) return "sentiment";
  if (t.includes("news analyst") || t.includes("news perspective")) return "news";
  if (t.includes("debate") || t.includes("bull vs bear")) return "debate";
  if (t.includes("risk panel") || t.includes("risk debate")) return "risk";

  return null;
}

/* ── Event Bus ─────────────────────────────────────────── */

export interface AnalysisEvent {
  event: string;
  data: Record<string, unknown>;
}

interface AnalysisStream {
  events: AnalysisEvent[];
  listeners: Set<(event: AnalysisEvent) => void>;
  completed: boolean;
}

// Use globalThis to survive Next.js HMR and ensure the same Map
// is shared across all route handlers in the same Node.js process.
const globalForStreams = globalThis as unknown as {
  __analysisStreams?: Map<string, AnalysisStream>;
};
if (!globalForStreams.__analysisStreams) {
  globalForStreams.__analysisStreams = new Map();
}
const streams = globalForStreams.__analysisStreams;

export function createStream(symbol: string): AnalysisStream {
  const existing = streams.get(symbol);
  if (existing) {
    // Clean up old stream's listeners
    existing.listeners.clear();
  }
  const stream: AnalysisStream = {
    events: [],
    listeners: new Set(),
    completed: false,
  };
  streams.set(symbol, stream);
  return stream;
}

export function getStream(symbol: string): AnalysisStream | undefined {
  return streams.get(symbol);
}

export function pushEvent(symbol: string, evt: AnalysisEvent) {
  const stream = streams.get(symbol);
  if (!stream) return;
  stream.events.push(evt);
  for (const listener of stream.listeners) {
    try {
      listener(evt);
    } catch {
      // Don't let one listener break others
    }
  }
  if (evt.event === "analysis.complete" || evt.event === "analysis.error") {
    stream.completed = true;
    // Clean up after 5 minutes
    setTimeout(() => streams.delete(symbol), 5 * 60 * 1000);
  }
}

export function subscribe(
  symbol: string,
  callback: (event: AnalysisEvent) => void
): () => void {
  const stream = streams.get(symbol);
  if (!stream) return () => {};
  stream.listeners.add(callback);
  return () => {
    stream.listeners.delete(callback);
  };
}
