/**
 * GET /api/market/regime — current market regime assessment
 *
 * Calls the Hermes agent to assess macro conditions using momentum-mcp
 * tools (detect_macro_regime, analyze_breadth, get_tv_analysis for SPY/QQQ).
 *
 * Results are cached in-memory with a 15-minute TTL during market hours
 * (60-min outside) to avoid redundant agent calls.
 *
 * Used by: Discovery page regime sidebar, scan pipeline regime gate.
 *
 * Refs: feature-discovery.md §4.3, scan-market skill §Prerequisites
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";

/* ── Types ──────────────────────────────────────────────── */

export interface RegimeAssessment {
  regime: "RISK_ON" | "MODERATE" | "CAUTIOUS" | "OFF";
  spyChange: number;
  qqqChange: number;
  vix: number;
  breadthAbove200: number;
  breadthAbove50: number;
  sectorLeaders: string[];
  sectorLaggards: string[];
  reasoning: string;
  scanGuidance: string;
  timestamp: string;
  source: "agent" | "fallback";
}

/* ── In-memory cache ───────────────────────────────────── */

interface CachedRegime {
  data: RegimeAssessment;
  cachedAt: number;
}

const globalForRegime = globalThis as unknown as {
  __regimeCache?: CachedRegime | null;
};

const CACHE_TTL_MARKET_HOURS_MS = 15 * 60 * 1000; // 15 min
const CACHE_TTL_OFF_HOURS_MS = 60 * 60 * 1000; // 60 min

function getCachedRegime(): RegimeAssessment | null {
  const cached = globalForRegime.__regimeCache;
  if (!cached) return null;

  const age = Date.now() - cached.cachedAt;
  const ttl = CACHE_TTL_MARKET_HOURS_MS; // Use market hours TTL as default
  if (age > ttl) {
    globalForRegime.__regimeCache = null;
    return null;
  }
  return cached.data;
}

function setCachedRegime(data: RegimeAssessment): void {
  globalForRegime.__regimeCache = { data, cachedAt: Date.now() };
}

/* ── Hermes config ─────────────────────────────────────── */

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

/* ── Route handler ─────────────────────────────────────── */

export async function GET(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  // Return cached if fresh
  const cached = getCachedRegime();
  if (cached) {
    return NextResponse.json(cached);
  }

  // If agent not configured, return a fallback
  if (!hermesApiUrl() || !hermesApiKey()) {
    const fallback = buildFallbackRegime();
    setCachedRegime(fallback);
    return NextResponse.json(fallback);
  }

  try {
    const regime = await fetchRegimeFromAgent();
    setCachedRegime(regime);
    return NextResponse.json(regime);
  } catch (err) {
    console.error("[market/regime] Agent call failed:", err);
    // Return fallback on error so the scan pipeline can proceed
    const fallback = buildFallbackRegime();
    fallback.reasoning = `Agent unavailable: ${err instanceof Error ? err.message : "unknown error"}. Using neutral fallback.`;
    return NextResponse.json(fallback);
  }
}

/* ── Agent call ────────────────────────────────────────── */

async function fetchRegimeFromAgent(): Promise<RegimeAssessment> {
  const ac = new AbortController();
  const timeout = AbortSignal.timeout(30_000);
  timeout.addEventListener("abort", () => ac.abort(timeout.reason), { once: true });

  const resp = await fetch(`${hermesApiUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${hermesApiKey()}`,
    },
    body: JSON.stringify({
      model: hermesModel(),
      messages: [
        {
          role: "system",
          content: `You are the Altoguarda trading assistant running the assess-market-regime skill.

RULES:
- Use momentum-mcp tools to assess current market conditions.
- Call detect_macro_regime for the overall market regime.
- Call analyze_breadth for market internals.
- Call get_tv_analysis for SPY and QQQ daily timeframes.
- Synthesize into a single regime classification.

REGIME DEFINITIONS:
- RISK_ON: Broad advance, SPY above 50 SMA, VIX < 20, breadth > 60%, most sectors participating
- MODERATE: Selective advance, mixed breadth 40-60%, VIX 15-25, some sector rotation
- CAUTIOUS: Narrow advance, breadth < 40%, VIX > 25, defensive sectors leading
- OFF: Broad decline, SPY below 200 SMA, VIX > 30, or major breakdown in progress

Return ONLY a JSON object (no markdown, no explanation):
{
  "regime": "RISK_ON|MODERATE|CAUTIOUS|OFF",
  "spyChange": 0.42,
  "qqqChange": 0.67,
  "vix": 13.2,
  "breadthAbove200": 64,
  "breadthAbove50": 58,
  "sectorLeaders": ["Technology", "Healthcare"],
  "sectorLaggards": ["Energy", "Utilities"],
  "reasoning": "One paragraph explaining the assessment",
  "scanGuidance": "What types of setups to favor in this regime"
}`,
        },
        {
          role: "user",
          content: "Assess the current market regime for swing trading. What is the overall market condition right now?",
        },
      ],
      stream: true,
    }),
    signal: ac.signal,
  });

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Agent error: ${resp.status} ${body.slice(0, 200)}`);
  }

  // Parse streaming response, collect text
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let fullText = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload);
          // Skip tool event chunks
          if (chunk.tool && chunk.status && !chunk.choices) continue;
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) fullText += delta;
        } catch {
          // Skip unparseable
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return parseRegimeResponse(fullText);
}

/* ── Parse agent response ──────────────────────────────── */

function parseRegimeResponse(text: string): RegimeAssessment {
  // Try to extract JSON from response
  const jsonMatch = text.match(/\{[\s\S]*"regime"[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn("[market/regime] No JSON found in agent response, using fallback");
    return buildFallbackRegime();
  }

  try {
    const data = JSON.parse(jsonMatch[0]);
    const validRegimes = ["RISK_ON", "MODERATE", "CAUTIOUS", "OFF"];
    const regime = validRegimes.includes(data.regime) ? data.regime : "MODERATE";

    return {
      regime,
      spyChange: typeof data.spyChange === "number" ? data.spyChange : 0,
      qqqChange: typeof data.qqqChange === "number" ? data.qqqChange : 0,
      vix: typeof data.vix === "number" ? data.vix : 20,
      breadthAbove200: typeof data.breadthAbove200 === "number" ? data.breadthAbove200 : 50,
      breadthAbove50: typeof data.breadthAbove50 === "number" ? data.breadthAbove50 : 50,
      sectorLeaders: Array.isArray(data.sectorLeaders) ? data.sectorLeaders : [],
      sectorLaggards: Array.isArray(data.sectorLaggards) ? data.sectorLaggards : [],
      reasoning: data.reasoning ?? "Assessment from agent tools.",
      scanGuidance: data.scanGuidance ?? "Evaluate all setup types.",
      timestamp: new Date().toISOString(),
      source: "agent",
    };
  } catch {
    console.warn("[market/regime] Failed to parse regime JSON");
    return buildFallbackRegime();
  }
}

function buildFallbackRegime(): RegimeAssessment {
  return {
    regime: "MODERATE",
    spyChange: 0,
    qqqChange: 0,
    vix: 20,
    breadthAbove200: 50,
    breadthAbove50: 50,
    sectorLeaders: [],
    sectorLaggards: [],
    reasoning: "Fallback — agent not available or market data unavailable. Using neutral regime.",
    scanGuidance: "Evaluate all setup types with standard score thresholds.",
    timestamp: new Date().toISOString(),
    source: "fallback",
  };
}
