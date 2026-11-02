/**
 * POST /api/discover/scan — trigger a new market scan via the Hermes agent
 *
 * 1. Pre-fetches a candidate universe from the broker API (market movers,
 *    most active stocks) — these endpoints are reliable and fast.
 * 2. Sends the universe + analysis instructions to the Hermes agent.
 * 3. The agent evaluates each candidate with momentum-mcp tools
 *    (get_tv_analysis, get_fundamentals, etc.) and POSTs results
 *    back to POST /api/discover.
 *
 * This approach avoids depending on bulk screening MCP tools that may
 * not exist. The broker provides the universe; the agent provides the
 * analysis and scoring.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import {
  createScanRun,
  completeScanRun,
  failScanRun,
  insertSingleCandidate,
  getLatestScan,
  type ScanCandidateInput,
} from "@/lib/services/discovery-service";
import { getBroker } from "@/lib/broker";
import type { MarketMover, MostActiveStock } from "@/lib/broker/types";
import {
  createScanStream,
  pushScanEvent,
  inferSymbolFromText,
} from "@/lib/scan-events";

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

const SCAN_COOLDOWN_MS = 5 * 60 * 1000;
const PER_STOCK_TIMEOUT_MS = 90_000; // 90 seconds per stock

/* ── Build a candidate universe from the broker API ─────── */

interface UniverseStock {
  symbol: string;
  source: string;
  price?: number;
  changePct?: number;
  volume?: number;
}

// Fallback universe of liquid, well-known stocks for when broker API
// returns sparse data (weekends, holidays, pre-market).
const FALLBACK_UNIVERSE = [
  "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "AMD",
  "AVGO", "CRM", "NFLX", "COST", "LLY", "JPM", "V", "UNH",
  "MA", "HD", "PG", "ABBV", "MRK", "ORCL", "ADBE", "ASML",
];

async function fetchCandidateUniverse(): Promise<UniverseStock[]> {
  const broker = getBroker();
  const seen = new Set<string>();
  const universe: UniverseStock[] = [];

  const add = (s: UniverseStock) => {
    if (seen.has(s.symbol)) return;
    seen.add(s.symbol);
    universe.push(s);
  };

  // Fetch in parallel — market movers + most active
  const [moversResult, activeResult] = await Promise.allSettled([
    broker.getMarketMovers?.("stocks") as Promise<{
      gainers: MarketMover[];
      losers: MarketMover[];
    }>,
    broker.getMostActiveStocks?.("volume", 20) as Promise<MostActiveStock[]>,
  ]);

  if (moversResult.status === "fulfilled" && moversResult.value) {
    for (const g of moversResult.value.gainers ?? []) {
      if (g.price >= 5 && g.price <= 500 && g.percent_change > 1) {
        add({
          symbol: g.symbol,
          source: "gainer",
          price: g.price,
          changePct: g.percent_change,
          volume: g.volume,
        });
      }
    }
    for (const l of (moversResult.value.losers ?? []).slice(0, 5)) {
      if (l.price >= 5 && l.price <= 500 && l.percent_change < -3) {
        add({
          symbol: l.symbol,
          source: "oversold",
          price: l.price,
          changePct: l.percent_change,
          volume: l.volume,
        });
      }
    }
  }

  if (activeResult.status === "fulfilled" && activeResult.value) {
    for (const a of activeResult.value) {
      add({
        symbol: a.symbol,
        source: "most_active",
        volume: a.volume,
      });
    }
  }

  // If broker returned few results (weekend, holiday, pre-market),
  // supplement with well-known liquid stocks so the agent has something
  // to analyze. The agent will still score each on merit.
  if (universe.length < 10) {
    console.log(
      `[discover/scan] Broker returned ${universe.length} candidates, supplementing with fallback universe`
    );
    for (const sym of FALLBACK_UNIVERSE) {
      add({ symbol: sym, source: "watchlist" });
      if (universe.length >= 24) break;
    }
  }

  return universe;
}

function buildSingleStockPrompt(s: UniverseStock): string {
  return `Analyze ${s.symbol} as a swing trade candidate.${s.price ? ` Current price: $${s.price.toFixed(2)}.` : ""}${s.changePct != null ? ` Today's change: ${s.changePct > 0 ? "+" : ""}${s.changePct.toFixed(1)}%.` : ""}

Use the momentum-mcp tools:
1. Call get_tv_analysis for the daily timeframe
2. Call get_fundamentals for key metrics
3. If promising, call get_historical_data (daily, 3 months)

Score 0-100:
- TradingView STRONG_BUY/BUY: +30
- Price above 50 & 200 MA: +20
- Positive earnings growth: +15
- RS outperforming SPY: +15
- Volume above average: +10
- Clean higher-highs/lows: +10

DISQUALIFY (score=0) if: STRONG_SELL/SELL consensus, below 200 MA, RSI>80, earnings within 3 days.

Classify setup: VCP | PULLBACK | BREAKOUT | RS_LEADER | NONE

Respond ONLY with a JSON object (no markdown, no explanation):
{
  "symbol": "${s.symbol}",
  "companyName": "...",
  "score": 0-100,
  "setupType": "VCP|PULLBACK|BREAKOUT|RS_LEADER|NONE",
  "currentPrice": 123.45,
  "entryZone": "$X-$Y",
  "stopArea": "$Z",
  "targetArea": "$W",
  "rewardToRisk": 2.5,
  "volumeSignal": "ACCUMULATION|DISTRIBUTION|NEUTRAL",
  "relativeStrength": 0-99,
  "sector": "...",
  "earningsDays": 45,
  "riskNote": "...",
  "trendStatus": "One-line trend assessment"
}`;
}

/* ── Route handler ──────────────────────────────────────── */

export async function POST(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  if (!hermesApiUrl() || !hermesApiKey()) {
    return NextResponse.json(
      {
        error: "Agent not configured",
        detail:
          "HERMES_API_URL and HERMES_API_KEY must be set to trigger scans.",
      },
      { status: 503 }
    );
  }

  // Cooldown check
  const latest = await getLatestScan();
  if (latest) {
    const elapsed = Date.now() - new Date(latest.startedAt).getTime();
    if (elapsed < SCAN_COOLDOWN_MS && latest.status === "RUNNING") {
      return NextResponse.json(
        {
          error: "Scan already in progress",
          scanId: latest.scanId,
          startedAt: latest.startedAt,
        },
        { status: 409 }
      );
    }
  }

  // Pre-fetch candidate universe from broker
  let universe: UniverseStock[];
  try {
    universe = await fetchCandidateUniverse();
  } catch (err) {
    console.error("[discover/scan] Failed to fetch universe:", err);
    return NextResponse.json(
      {
        error: "Failed to fetch market data",
        detail:
          "Could not retrieve market movers from the broker. The market may be closed or the broker may be unavailable.",
      },
      { status: 502 }
    );
  }

  // Create a scan run + event stream
  const run = await createScanRun("user");
  createScanStream(run.scanId);

  pushScanEvent(run.scanId, {
    event: "scan.started",
    data: {
      scanId: run.scanId,
      candidateCount: universe.length,
      candidates: universe.map((u) => ({
        symbol: u.symbol,
        source: u.source,
        price: u.price,
        changePct: u.changePct,
      })),
    },
  });

  // Fire-and-forget: analyze each stock sequentially, one at a time
  runSequentialScan(run.scanId, universe).catch(async (err) => {
    console.error("[discover/scan] Sequential scan failed:", err);
    pushScanEvent(run.scanId, {
      event: "scan.error",
      data: { message: err instanceof Error ? err.message : "Scan failed" },
    });
    try {
      await failScanRun(
        run.scanId,
        err instanceof Error ? err.message : "Scan failed"
      );
    } catch (dbErr) {
      console.error("[discover/scan] Failed to mark scan as failed:", dbErr);
    }
  });

  return NextResponse.json(
    {
      scanId: run.scanId,
      status: "RUNNING",
      message: `Scan triggered. Analyzing ${universe.length} candidates one by one.`,
      candidateCount: universe.length,
    },
    { status: 202 }
  );
}

/* ── DELETE: cancel a running scan ─────────────────────── */

export async function DELETE(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  const latest = await getLatestScan();
  if (!latest || latest.status !== "RUNNING") {
    return NextResponse.json({ error: "No running scan to cancel" }, { status: 404 });
  }

  const cancelled = await failScanRun(latest.scanId, "Cancelled by user");

  pushScanEvent(latest.scanId, {
    event: "scan.error",
    data: { message: "Scan cancelled by user" },
  });

  return NextResponse.json({
    scanId: cancelled.scanId,
    status: cancelled.status,
    message: "Scan cancelled",
  });
}

/* ── Per-stock sequential scan ──────────────────────────── */

async function runSequentialScan(scanId: string, universe: UniverseStock[]) {
  const qualifiedCandidates: ScanCandidateInput[] = [];

  for (let i = 0; i < universe.length; i++) {
    const stock = universe[i];
    const symbol = stock.symbol;

    // Signal: now analyzing this stock
    pushScanEvent(scanId, {
      event: "scan.analyzing",
      data: { symbol, progress: i, total: universe.length },
    });

    try {
      const result = await analyzeOneStock(scanId, stock, universe.length);

      if (result && result.score >= 50) {
        result.rank = qualifiedCandidates.length + 1;
        qualifiedCandidates.push(result);
        await insertSingleCandidate(scanId, result);
      }

      // Push per-stock result to UI
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol,
          index: i,
          progress: i + 1,
          total: universe.length,
          result: result ?? { symbol, score: 0, setupType: "NONE", trendStatus: "Disqualified or insufficient data" },
        },
      });
    } catch (err) {
      console.error(`[discover/scan] Failed to analyze ${symbol}:`, err);
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol,
          index: i,
          progress: i + 1,
          total: universe.length,
          result: { symbol, score: 0, setupType: "ERROR", trendStatus: "Analysis failed" },
        },
      });
    }
  }

  // Final: mark scan complete
  const status = qualifiedCandidates.length > 0 ? "COMPLETED" as const : "NO_TRADE" as const;
  await completeScanRun({
    scanId,
    status,
    noTradeReason: status === "NO_TRADE" ? "No candidates scored >= 50" : undefined,
    candidates: [], // Already inserted individually
  });

  // Update candidateCount
  pushScanEvent(scanId, {
    event: "scan.complete",
    data: {
      analyzed: universe.length,
      total: universe.length,
      qualified: qualifiedCandidates.length,
    },
  });

  console.log(
    `[discover/scan] Sequential scan done. ${qualifiedCandidates.length}/${universe.length} qualified.`
  );
}

/** Analyze a single stock via Hermes and extract the structured result. */
async function analyzeOneStock(
  scanId: string,
  stock: UniverseStock,
  totalStocks: number
): Promise<ScanCandidateInput | null> {
  const prompt = buildSingleStockPrompt(stock);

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
          content: `You are the Altoguarda trading assistant running the evaluate-candidate skill.

RULES:
- Analyze ONLY the one stock provided.
- Use momentum-mcp tools: get_tv_analysis, get_fundamentals, get_historical_data.
- If a tool fails, continue with remaining data — do not stop.
- Score 0-100 based on: TradingView consensus (30), MA alignment (20), RS (15), fundamentals (15), volume (10), trend (10).
- DISQUALIFY (score=0) if: STRONG_SELL/SELL consensus, below falling 200 MA, RSI>80, earnings within 3 days.
- For score >= 50: include entryZone, stopArea, targetArea, rewardToRisk.
- Return ONLY a JSON object. No markdown fences, no explanation, no preamble.`,
        },
        { role: "user", content: prompt },
      ],
      stream: true,
    }),
    signal: AbortSignal.timeout(PER_STOCK_TIMEOUT_MS),
  });

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    console.error(`[discover/scan] Agent error for ${stock.symbol}: ${resp.status} ${body.slice(0, 200)}`);
    return null;
  }

  // Parse the streaming response: relay tool events to UI, collect text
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

          // Relay tool events to UI
          if (chunk.tool && chunk.status && !chunk.choices) {
            pushScanEvent(scanId, {
              event: "scan.tool",
              data: {
                tool: chunk.tool,
                label: chunk.label || chunk.preview || "",
                symbol: stock.symbol,
                progress: 0,
                total: totalStocks,
              },
            });
            continue;
          }

          // Collect text content
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            // Relay short writing events to UI
            if (fullText.length % 80 < (delta as string).length) {
              pushScanEvent(scanId, {
                event: "scan.writing",
                data: { text: delta, symbol: stock.symbol },
              });
            }
          }
        } catch {
          // Skip unparseable
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  // Extract JSON from the response text
  return parseStockResult(fullText, stock.symbol);
}

/** Parse the agent's text response into a structured candidate result. */
function parseStockResult(text: string, symbol: string): ScanCandidateInput | null {
  // Try to find JSON in the response
  const jsonMatch = text.match(/\{[\s\S]*"symbol"[\s\S]*"score"[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn(`[discover/scan] No JSON found in response for ${symbol}`);
    return null;
  }

  try {
    const data = JSON.parse(jsonMatch[0]);
    return {
      symbol: data.symbol ?? symbol,
      companyName: data.companyName,
      score: typeof data.score === "number" ? data.score : 0,
      rank: 0, // Assigned later
      setupType: data.setupType ?? "NONE",
      currentPrice: typeof data.currentPrice === "number" ? data.currentPrice : undefined,
      entryZone: data.entryZone,
      stopArea: data.stopArea,
      targetArea: data.targetArea,
      rewardToRisk: typeof data.rewardToRisk === "number" ? data.rewardToRisk : undefined,
      volumeSignal: data.volumeSignal,
      relativeStrength: typeof data.relativeStrength === "number" ? data.relativeStrength : undefined,
      sector: data.sector,
      earningsDays: typeof data.earningsDays === "number" ? data.earningsDays : undefined,
      riskNote: data.riskNote,
      trendStatus: data.trendStatus,
      scansMatched: data.scansMatched ?? [data.setupType ?? "SCAN"],
    };
  } catch (err) {
    console.warn(`[discover/scan] Failed to parse JSON for ${symbol}:`, err);
    return null;
  }
}
