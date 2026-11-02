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
  failScanRun,
  getLatestScan,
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
const AGENT_TIMEOUT_MS = 600_000; // 10 minutes — full universe scan with MCP tool calls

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

function buildScanPrompt(universe: UniverseStock[]): string {
  const stockLines = universe
    .map(
      (s) =>
        `- ${s.symbol} (${s.source}${s.price ? `, $${s.price.toFixed(2)}` : ""}${s.changePct != null ? `, ${s.changePct > 0 ? "+" : ""}${s.changePct.toFixed(1)}%` : ""}${s.volume ? `, vol: ${(s.volume / 1e6).toFixed(1)}M` : ""})`
    )
    .join("\n");

  return `Run a market scan on these ${universe.length} candidate stocks, which were pre-screened from today's market movers and most active stocks:

${stockLines}

For each candidate, use the available momentum-mcp tools to evaluate it:

1. Call get_tv_analysis (TradingView) for the daily timeframe to get the technical consensus (buy/sell/neutral, oscillator & MA signals)
2. Call get_fundamentals to get key metrics (P/E, market cap, sector, earnings)
3. If the stock looks promising from steps 1-2, call get_historical_data (daily, 3 months) to verify the trend structure

SCORING CRITERIA (score 0-100):
- TradingView consensus STRONG_BUY or BUY: +30 points
- Price above 50-day and 200-day MA: +20 points
- Positive earnings growth or beat: +15 points
- Volume above average: +10 points
- Relative strength (outperforming SPY): +15 points
- Clean trend (higher highs/lows): +10 points

SETUP TYPE CLASSIFICATION:
- VCP: Tight consolidation near highs, declining volume → volatility contraction
- PULLBACK: Uptrend stock pulling back to 21 EMA or 50 SMA support
- BREAKOUT: Price breaking above clear resistance on above-average volume
- RS_LEADER: Outperforming SPY over 1-3 months, in a defined uptrend

DISQUALIFY if:
- TradingView consensus is STRONG_SELL or SELL
- Price below 200-day MA (broken long-term trend)
- RSI > 80 (severely overbought)
- Earnings within 3 trading days

For qualifying candidates (score >= 50), determine:
- entryZone: price range for entry
- stopArea: where the setup invalidates (below key support)
- targetArea: first upside target (prior high, measured move, etc.)
- rewardToRisk: distance to target / distance to stop

After analyzing all stocks, POST the results to the web dashboard:

curl -s -X POST "$ALTOGUARDA_API_URL/api/discover" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: $ALTOGUARDA_API_KEY" \\
  -d '{
    "status": "COMPLETED",
    "regime": "<current market regime based on SPY trend>",
    "triggeredBy": "user",
    "candidates": [
      {
        "symbol": "AAPL",
        "companyName": "Apple Inc.",
        "score": 85,
        "rank": 1,
        "setupType": "VCP",
        "currentPrice": 175.50,
        "entryZone": "$173-$176",
        "stopArea": "$168",
        "targetArea": "$190",
        "rewardToRisk": 2.8,
        "volumeSignal": "ACCUMULATION",
        "relativeStrength": 88,
        "sector": "Technology",
        "earningsDays": 45,
        "scansMatched": ["VCP"],
        "riskNote": "Near all-time high",
        "trendStatus": "Strong uptrend, above all major MAs"
      }
    ]
  }'

If NO candidates score >= 50, POST with status "NO_TRADE" and explain why.
Include ALL candidates that score >= 50, ranked by score descending.
The top candidate gets rank 1, second gets rank 2, etc.`;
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
  const prompt = buildScanPrompt(universe);
  const symbols = universe.map((u) => u.symbol);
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

  // Fire-and-forget: agent analyzes the universe, we parse streaming events
  triggerAgentScan(run.scanId, symbols, prompt).catch(async (err) => {
    console.error("[discover/scan] Agent trigger failed:", err);
    pushScanEvent(run.scanId, {
      event: "scan.error",
      data: { message: err instanceof Error ? err.message : "Agent scan failed" },
    });
    try {
      await failScanRun(
        run.scanId,
        err instanceof Error ? err.message : "Agent scan failed"
      );
    } catch (dbErr) {
      console.error("[discover/scan] Failed to mark scan as failed:", dbErr);
    }
  });

  return NextResponse.json(
    {
      scanId: run.scanId,
      status: "RUNNING",
      message: `Scan triggered. Analyzing ${universe.length} candidates from market movers.`,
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

async function triggerAgentScan(scanId: string, symbols: string[], prompt: string) {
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
          content:
            "You are the Altoguarda trading assistant. Analyze each candidate stock using available momentum-mcp tools and produce a scored, ranked watchlist. Be thorough but practical — analyze all candidates.",
        },
        { role: "user", content: prompt },
      ],
      stream: true,
    }),
    signal: AbortSignal.timeout(AGENT_TIMEOUT_MS),
  });

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    throw new Error(`Agent responded ${resp.status}: ${body.slice(0, 200)}`);
  }

  // Parse the streaming response to extract tool calls and text content,
  // pushing progress events so the UI can show live updates.
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let currentSymbol: string | null = null;
  const analyzedSymbols = new Set<string>();
  let textBuffer = "";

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

          // Tool events: { tool, label?, status }
          if (chunk.tool && chunk.status && !chunk.choices) {
            const toolName = (chunk.tool || "") as string;
            const label = (chunk.label || chunk.preview || "") as string;

            // Detect which symbol the agent is analyzing from tool args or label
            const sym = inferSymbolFromText(
              `${toolName} ${label}`,
              symbols
            );
            if (sym && sym !== currentSymbol) {
              currentSymbol = sym;
              analyzedSymbols.add(sym);
              pushScanEvent(scanId, {
                event: "scan.analyzing",
                data: {
                  symbol: sym,
                  progress: analyzedSymbols.size,
                  total: symbols.length,
                },
              });
            }

            pushScanEvent(scanId, {
              event: "scan.tool",
              data: {
                tool: toolName,
                label,
                symbol: currentSymbol,
                progress: analyzedSymbols.size,
                total: symbols.length,
              },
            });
            continue;
          }

          // Text content
          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            textBuffer += delta;

            // Check for symbol mentions in text
            const sym = inferSymbolFromText(delta, symbols);
            if (sym && sym !== currentSymbol) {
              currentSymbol = sym;
              analyzedSymbols.add(sym);
              pushScanEvent(scanId, {
                event: "scan.analyzing",
                data: {
                  symbol: sym,
                  progress: analyzedSymbols.size,
                  total: symbols.length,
                },
              });
            }

            pushScanEvent(scanId, {
              event: "scan.writing",
              data: { text: delta, symbol: currentSymbol },
            });

            if (textBuffer.length > 500) textBuffer = textBuffer.slice(-200);
          }

          // Finish
          if (chunk.choices?.[0]?.finish_reason) {
            pushScanEvent(scanId, {
              event: "scan.complete",
              data: {
                analyzed: analyzedSymbols.size,
                total: symbols.length,
                symbols: Array.from(analyzedSymbols),
              },
            });
          }
        } catch {
          // Skip unparseable lines
        }
      }
    }

    console.log(
      `[discover/scan] Stream ended. Analyzed ${analyzedSymbols.size}/${symbols.length} symbols`
    );
  } finally {
    reader.releaseLock();
  }
}
