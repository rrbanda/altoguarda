/**
 * Shared in-memory event bus for analysis streaming.
 *
 * The trigger route calls Hermes with stream:true and pushes parsed
 * events here. The SSE stream route subscribes and relays events to
 * the browser. This ensures a single Hermes call per analysis.
 */

/* ── Phase Classification ──────────────────────────────── */

export type PhaseKey = "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk";

// Hermes prefixes MCP tools with mcp__momentum_mcp__ — strip to match
function stripMcpPrefix(name: string): string {
  return name.replace(/^mcp__momentum_mcp__/, "");
}

// Map exact MCP tool names to phases for reliable matching
const TOOL_PHASE_MAP: Record<string, PhaseKey> = {
  get_historical_data: "technical",
  analyze_technicals: "technical",
  detect_patterns: "technical",
  get_stock_latest_quote: "technical",
  generate_chart: "technical",
  get_stock_fundamentals: "fundamental",
  scan_earnings_radar: "fundamental",
  get_earnings_calendar: "fundamental",
  get_stock_overview: "fundamental",
  get_company_profile: "fundamental",
  fetch_ticker_news: "sentiment",
  detect_macro_regime: "sentiment",
  get_market_summary: "news",
  get_options_chain: "sentiment",
  get_insider_trades: "fundamental",
  get_institutional_holders: "fundamental",
  scan_lookup_symbol: "technical",
};

export function classifyPhase(toolName: string, preview: string): PhaseKey | null {
  const stripped = stripMcpPrefix(toolName);
  const exact = TOOL_PHASE_MAP[stripped];
  if (exact) return exact;

  const t = stripped.toLowerCase();
  const p = preview.toLowerCase();

  // Hermes internal tools — use preview to classify
  if (t === "tool_search" || t === "tool_describe" || t === "execute_code" || t === "read_file") {
    if (p.includes("technical") || p.includes("chart") || p.includes("historical") || p.includes("pattern")) return "technical";
    if (p.includes("fundamental") || p.includes("earning") || p.includes("financial") || p.includes("valuation")) return "fundamental";
    if (p.includes("sentiment") || p.includes("options") || p.includes("macro") || p.includes("regime")) return "sentiment";
    if (p.includes("news") || p.includes("headline") || p.includes("filing") || p.includes("catalyst")) return "news";
    if (p.includes("bull") || p.includes("bear") || p.includes("debate") || p.includes("synthesis")) return "debate";
    if (p.includes("risk") || p.includes("aggressive") || p.includes("conservative") || p.includes("position")) return "risk";
    return null;
  }

  // Technical
  if (
    t.includes("chart") || t.includes("technical") || t.includes("candle") ||
    t.includes("indicator") || t.includes("historical_data") ||
    t.includes("generate_chart") || t.includes("price_action") ||
    p.includes("technical analyst") || p.includes("phase 1")
  ) return "technical";

  // Fundamental
  if (
    t.includes("earning") || t.includes("fundamental") || t.includes("financial") ||
    t.includes("valuation") || t.includes("balance") || t.includes("income") ||
    t.includes("stock_fundamental") ||
    p.includes("fundamental analyst") || p.includes("phase 2")
  ) return "fundamental";

  // Sentiment
  if (
    t.includes("sentiment") || t.includes("options") || t.includes("short_interest") ||
    t.includes("macro") || t.includes("regime") ||
    p.includes("sentiment analyst") || p.includes("phase 3")
  ) return "sentiment";

  // News
  if (
    t.includes("news") || t.includes("sec") || t.includes("filing") ||
    t.includes("catalyst") || t.includes("headline") ||
    p.includes("news analyst") || p.includes("phase 4")
  ) return "news";

  // Debate
  if (
    t.includes("debate") || t.includes("bull") || t.includes("bear") ||
    t.includes("synthesis") || t.includes("adversarial") ||
    p.includes("debate") || p.includes("phase 5")
  ) return "debate";

  // Risk
  if (
    t.includes("risk") || t.includes("position_size") || t.includes("stop_loss") ||
    p.includes("risk") || p.includes("aggressive") || p.includes("conservative") ||
    p.includes("phase 6")
  ) return "risk";

  return null;
}

export function inferPhaseFromText(text: string): PhaseKey | null {
  const t = text.toLowerCase();

  // Strong multi-word anchors only — single words like "risk" or "news"
  // appear in normal prose and cause erratic phase jumping.

  // Persona headers (highest confidence)
  if (/\btechnical\s+analyst\b/.test(t) || /\btechnical\s+perspective\b/.test(t)) return "technical";
  if (/\bfundamental\s+analyst\b/.test(t) || /\bfundamental\s+perspective\b/.test(t)) return "fundamental";
  if (/\bsentiment\s+analyst\b/.test(t) || /\bsentiment\s+perspective\b/.test(t)) return "sentiment";
  if (/\bnews\s+analyst\b/.test(t) || /\bnews\s+perspective\b/.test(t)) return "news";

  // Phase section headers
  if (/\b(?:phase\s+1|technical\s+analysis)\b/.test(t) && t.includes("chart")) return "technical";
  if (/\b(?:phase\s+2|fundamental\s+analysis)\b/.test(t) && (t.includes("earning") || t.includes("financial"))) return "fundamental";
  if (/\b(?:phase\s+3|sentiment\s+analysis)\b/.test(t)) return "sentiment";
  if (/\b(?:phase\s+4|news\s+analysis|catalyst\s+analysis)\b/.test(t)) return "news";
  if (/\b(?:bull\s*\/?\s*bear\s+debate|adversarial\s+debate|research\s+synthesis)\b/.test(t)) return "debate";
  if (/\b(?:risk\s+(?:assessment|debate|panel)|position\s+sizing|3-way\s+risk)\b/.test(t)) return "risk";

  // Subagent delegation
  if (t.includes("bull case") && t.includes("bear case")) return "debate";
  if (/\b(?:aggressive|conservative|neutral)\s+(?:risk|perspective)\b/.test(t)) return "risk";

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
