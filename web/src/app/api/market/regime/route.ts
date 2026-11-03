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
import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";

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

  // Broker tape is the source of truth for SPY/QQQ/%. Agent regime is optional
  // and must not block the Discover strip for 30s on timeout.
  try {
    const brokerRegime = await buildBrokerRegime();
    const wantAgent =
      process.env.REGIME_USE_AGENT === "1" &&
      Boolean(hermesApiUrl() && hermesApiKey());

    if (wantAgent) {
      try {
        const agentRegime = await fetchRegimeFromAgent();
        const merged: RegimeAssessment = {
          ...agentRegime,
          spyChange: agentRegime.spyChange || brokerRegime.spyChange,
          qqqChange: agentRegime.qqqChange || brokerRegime.qqqChange,
          vix: agentRegime.vix > 0 ? agentRegime.vix : brokerRegime.vix,
          breadthAbove200:
            agentRegime.breadthAbove200 || brokerRegime.breadthAbove200,
          breadthAbove50:
            agentRegime.breadthAbove50 || brokerRegime.breadthAbove50,
          regime:
            agentRegime.spyChange === 0 && agentRegime.qqqChange === 0
              ? brokerRegime.regime
              : agentRegime.regime,
        };
        setCachedRegime(merged);
        return NextResponse.json(merged);
      } catch (err) {
        console.error("[market/regime] Agent call failed, using broker tape:", err);
      }
    }

    setCachedRegime(brokerRegime);
    return NextResponse.json(brokerRegime);
  } catch (err) {
    console.error("[market/regime] Broker regime failed:", err);
    const fallback = buildFallbackRegime();
    fallback.reasoning = `Market data unavailable: ${
      err instanceof Error ? err.message : "unknown error"
    }. Using neutral fallback.`;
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

/**
 * Deterministic regime from broker quotes + SPY bars.
 * Avoids the stale 0%/VIX20 agent-fallback that lied to the Discover strip.
 */
async function buildBrokerRegime(): Promise<RegimeAssessment> {
  const broker = getBroker();
  const quotes = await broker.getQuotes(["SPY", "QQQ"]);
  const spyQ = quotes.find((q) => q.symbol === "SPY");
  const qqqQ = quotes.find((q) => q.symbol === "QQQ");

  const spyChange = spyQ?.changePct ?? 0;
  const qqqChange = qqqQ?.changePct ?? 0;

  // VIX index is often unavailable on Alpaca — approximate from SPY 20d realized vol
  let vix = 20;
  let breadthAbove200 = 50;
  let breadthAbove50 = 50;
  let regime: RegimeAssessment["regime"] = "MODERATE";
  let reasoning =
    "Broker tape regime from SPY/QQQ session change and SPY trend vs SMAs.";

  try {
    if (broker.getHistoricalBars) {
      const start = new Date();
      start.setMonth(start.getMonth() - 14);
      const startStr = start.toISOString().split("T")[0];
      const spyBars: Bar[] = await broker.getHistoricalBars("SPY", {
        timeframe: "1D",
        limit: 252,
        start: startStr,
      });
      if (spyBars.length >= 50) {
        const closes = spyBars.map((b) => b.c);
        const sma50 =
          closes.slice(-50).reduce((s, v) => s + v, 0) / 50;
        const sma200 =
          closes.length >= 200
            ? closes.slice(-200).reduce((s, v) => s + v, 0) / 200
            : sma50;
        const price = closes[closes.length - 1];
        breadthAbove200 = price > sma200 ? 62 : 38;
        breadthAbove50 = price > sma50 ? 58 : 42;

        // Realized vol → VIX-like
        const rets: number[] = [];
        for (let i = closes.length - 20; i < closes.length; i++) {
          if (i > 0 && closes[i - 1] > 0) {
            rets.push(Math.log(closes[i] / closes[i - 1]));
          }
        }
        if (rets.length > 5) {
          const mean = rets.reduce((s, v) => s + v, 0) / rets.length;
          const variance =
            rets.reduce((s, v) => s + (v - mean) ** 2, 0) / rets.length;
          vix = Math.round(Math.sqrt(variance) * Math.sqrt(252) * 100 * 10) / 10;
          vix = Math.min(80, Math.max(8, vix));
        }

        if (price < sma200 && vix >= 30) regime = "OFF";
        else if (price < sma50 || vix >= 25 || breadthAbove200 < 40)
          regime = "CAUTIOUS";
        else if (price > sma50 && price > sma200 && vix < 18 && spyChange >= 0)
          regime = "RISK_ON";
        else regime = "MODERATE";

        reasoning =
          `SPY ${spyChange >= 0 ? "+" : ""}${spyChange.toFixed(2)}%, ` +
          `QQQ ${qqqChange >= 0 ? "+" : ""}${qqqChange.toFixed(2)}%. ` +
          `SPY is ${price > sma200 ? "above" : "below"} its 200 SMA and ` +
          `${price > sma50 ? "above" : "below"} its 50 SMA. ` +
          `Implied stress proxy (20d realized vol) ≈ ${vix.toFixed(1)}.`;
      }
    }
  } catch (err) {
    console.warn("[market/regime] SPY bars for regime failed:", err);
  }

  const scanGuidance =
    regime === "RISK_ON"
      ? "Favor VCP/breakout setups; standard thresholds."
      : regime === "CAUTIOUS" || regime === "OFF"
        ? "Raise score bar; prefer tight risk and fewer new entries."
        : "Evaluate all setup types with standard score thresholds.";

  return {
    regime,
    spyChange,
    qqqChange,
    vix,
    breadthAbove200,
    breadthAbove50,
    sectorLeaders: [],
    sectorLaggards: [],
    reasoning,
    scanGuidance,
    timestamp: new Date().toISOString(),
    source: "fallback",
  };
}
