/**
 * POST /api/discover/scan — orchestrate a full market scan pipeline
 *
 * 4-step pipeline:
 *   Step 1: Regime assessment (agent — single call, cached)
 *   Step 2: Universe build + deterministic pre-filter (no agent calls)
 *   Step 3: Agent enrichment (one call per qualified candidate)
 *   Step 4: Post-processing (deterministic scoring, queue assignment, persist)
 *
 * This approach uses the agent for what LLMs are good at (qualitative
 * judgment, pattern recognition) while computing scores deterministically.
 *
 * Refs: feature-discovery.md, scoring-engine.ts, universe-builder.ts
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
import {
  buildCandidateUniverse,
  SPY_SYMBOL,
} from "@/lib/services/universe-builder";
import {
  runPreFilter,
  computeCompositeScore,
  tvConsensusPoints,
  fundamentalPoints,
  classifyActionQueue,
  classifyVolumeSignal,
  type PreFilterResult,
} from "@/lib/services/scoring-engine";
import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";
import type { RegimeAssessment } from "@/app/api/market/regime/route";
import {
  createScanStream,
  pushScanEvent,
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

const SCAN_COOLDOWN_MS = 3 * 60 * 1000;
const PER_STOCK_TIMEOUT_MS = 45_000;

/* ── Route handler ──────────────────────────────────────── */

export async function POST(_req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  // Cooldown check
  const latest = await getLatestScan();
  if (latest) {
    const elapsed = Date.now() - new Date(latest.startedAt).getTime();
    if (elapsed < SCAN_COOLDOWN_MS && latest.status === "RUNNING") {
      return NextResponse.json(
        { error: "Scan already in progress", scanId: latest.scanId },
        { status: 409 }
      );
    }
  }

  // ── Market hours check ────────────────────────────────
  let marketOpen = true;
  let marketMessage = "";
  try {
    const broker = getBroker();
    if (broker.getMarketClock) {
      const clock = await broker.getMarketClock();
      marketOpen = clock.is_open;
      if (!marketOpen) {
        const nextOpen = new Date(clock.next_open);
        const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        const day = dayNames[nextOpen.getDay()];
        const time = nextOpen.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
        marketMessage = `Market is closed. Next open: ${day} ${time} ET. Scan will use last available data — results may be stale.`;
      }
    }
  } catch {
    // Can't determine market hours — proceed anyway
  }

  // ── STEP 1: Regime Assessment ─────────────────────────
  let regime: RegimeAssessment;
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const regimeResp = await fetch(`${baseUrl}/api/market/regime`, {
      headers: { cookie: _req.headers.get("cookie") ?? "" },
    });
    regime = await regimeResp.json();
  } catch {
    regime = {
      regime: "MODERATE",
      spyChange: 0, qqqChange: 0, vix: 20,
      breadthAbove200: 50, breadthAbove50: 50,
      sectorLeaders: [], sectorLaggards: [],
      reasoning: "Regime check unavailable — proceeding with neutral.",
      scanGuidance: "Evaluate all setup types.",
      timestamp: new Date().toISOString(),
      source: "fallback",
    };
  }

  // Regime gate: RISK_OFF → immediate NO_TRADE
  if (regime.regime === "OFF") {
    const run = await createScanRun("user", {
      regime: regime.regime,
      regimeData: JSON.stringify(regime),
    });
    await completeScanRun({
      scanId: run.scanId,
      status: "NO_TRADE",
      regime: regime.regime,
      regimeData: JSON.stringify(regime),
      noTradeReason: `Market regime is RISK_OFF: ${regime.reasoning}`,
      scanDurationMs: 0,
    });
    return NextResponse.json({
      scanId: run.scanId,
      status: "NO_TRADE",
      message: "Market regime is RISK_OFF — no scan performed.",
      regime: regime.regime,
    });
  }

  // Create scan run with regime context
  const run = await createScanRun("user", {
    regime: regime.regime,
    regimeData: JSON.stringify(regime),
  });
  createScanStream(run.scanId);

  // Fire-and-forget: run the pipeline
  runScanPipeline(run.scanId, regime, marketOpen, marketMessage).catch(
    async (err) => {
      console.error("[discover/scan] Pipeline failed:", err);
      pushScanEvent(run.scanId, {
        event: "scan.error",
        data: { message: err instanceof Error ? err.message : "Scan failed" },
      });
      try {
        await failScanRun(run.scanId, err instanceof Error ? err.message : "Scan failed");
      } catch (dbErr) {
        console.error("[discover/scan] Failed to mark scan as failed:", dbErr);
      }
    }
  );

  return NextResponse.json(
    {
      scanId: run.scanId,
      status: "RUNNING",
      message: "Scan pipeline started.",
      regime: regime.regime,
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
    return NextResponse.json(
      { error: "No running scan to cancel" },
      { status: 404 }
    );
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

/* ── Full pipeline ─────────────────────────────────────── */

async function runScanPipeline(
  scanId: string,
  regime: RegimeAssessment,
  marketOpen: boolean,
  marketMessage: string
) {
  const pipelineStart = Date.now();
  const broker = getBroker();

  // ── STEP 2: Build universe + deterministic pre-filter ──

  // 2a. Build universe — emit immediately so UI shows stock chips
  console.log(`[scan/${scanId}] Step 2a: Building universe...`);

  // If market closed, show a clear warning in the UI immediately
  if (!marketOpen) {
    pushScanEvent(scanId, {
      event: "scan.phase",
      data: { phase: "market_closed", message: marketMessage || "Market is closed. Using last available data." },
    });
  }

  pushScanEvent(scanId, {
    event: "scan.phase",
    data: { phase: "universe", message: marketOpen ? "Fetching market movers and most active stocks..." : "Building fallback universe (market closed)..." },
  });

  const universe = await buildCandidateUniverse();
  console.log(
    `[scan/${scanId}] Universe: ${universe.stocks.length} candidates ` +
    `(movers: ${universe.meta.moversCount}, active: ${universe.meta.activeCount}, ` +
    `fallback: ${universe.meta.fallbackCount}) in ${universe.meta.buildTimeMs}ms`
  );

  // Emit scan.started with FULL universe so UI shows all stock chips immediately
  pushScanEvent(scanId, {
    event: "scan.started",
    data: {
      scanId,
      candidateCount: universe.stocks.length,
      candidates: universe.stocks.map((u) => ({
        symbol: u.symbol,
        source: u.source,
        sources: u.sources,
        price: u.price,
        changePct: u.changePct,
      })),
    },
  });

  // 2b. Fetch SPY bars
  pushScanEvent(scanId, {
    event: "scan.phase",
    data: { phase: "prefilter", message: `Fetching price history for ${universe.stocks.length} stocks...` },
  });

  // Alpaca requires a `start` date for historical bars — compute 18 months back
  // to ensure we get 252+ trading days of data
  const barsStart = new Date();
  barsStart.setMonth(barsStart.getMonth() - 18);
  const barsStartStr = barsStart.toISOString().split("T")[0]; // "YYYY-MM-DD"

  let spyBars: Bar[] = [];
  try {
    if (broker.getHistoricalBars) {
      spyBars = await broker.getHistoricalBars(SPY_SYMBOL, {
        timeframe: "1D",
        limit: 252,
        start: barsStartStr,
      });
      console.log(`[scan/${scanId}] SPY bars: ${spyBars.length}`);
    }
  } catch (err) {
    console.warn(`[scan/${scanId}] Failed to fetch SPY bars:`, err);
  }

  // 2c. Fetch bars for all candidates — emit per-stock progress as each completes
  const barsMap = new Map<string, Bar[]>();
  const BATCH_SIZE = 5;
  let barsFetched = 0;

  for (let i = 0; i < universe.stocks.length; i += BATCH_SIZE) {
    const batch = universe.stocks.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (s) => {
        if (!broker.getHistoricalBars) return { symbol: s.symbol, bars: [] as Bar[] };
        try {
          const bars = await broker.getHistoricalBars(s.symbol, {
            timeframe: "1D",
            limit: 252,
            start: barsStartStr,
          });
          return { symbol: s.symbol, bars };
        } catch {
          return { symbol: s.symbol, bars: [] as Bar[] };
        }
      })
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        barsMap.set(result.value.symbol, result.value.bars);
        barsFetched++;
        // Signal per-stock bar fetch so the UI chip shows "analyzing" state
        pushScanEvent(scanId, {
          event: "scan.analyzing",
          data: {
            symbol: result.value.symbol,
            progress: barsFetched,
            total: universe.stocks.length,
          },
        });
      }
    }
  }

  // 2d. Run SEPA pre-filter on all candidates — emit per-stock results
  console.log(`[scan/${scanId}] Step 2d: Running SEPA pre-filter...`);
  pushScanEvent(scanId, {
    event: "scan.phase",
    data: { phase: "sepa", message: `Running SEPA 8-point trend template on ${barsFetched} stocks...` },
  });

  const preFilterResults: PreFilterResult[] = [];
  for (let idx = 0; idx < universe.stocks.length; idx++) {
    const stock = universe.stocks[idx];
    const bars = barsMap.get(stock.symbol) ?? [];

    if (bars.length < 50) {
      // Not enough data — mark as done with score 0
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol: stock.symbol, index: idx, progress: idx + 1,
          total: universe.stocks.length,
          result: { symbol: stock.symbol, score: 0, setupType: "SKIP", trendStatus: `Insufficient data (${bars.length} bars)` },
        },
      });
      continue;
    }

    const result = runPreFilter(stock.symbol, bars, spyBars, null);
    preFilterResults.push(result);

    if (!result.passes) {
      // Disqualified — show why in the chip
      const reason = result.disqualification.disqualified
        ? result.disqualification.reasons[0] ?? "Failed filters"
        : `SEPA ${result.sepa.passCount}/8`;
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol: stock.symbol, index: idx, progress: idx + 1,
          total: universe.stocks.length,
          result: { symbol: stock.symbol, score: result.baseScore.totalBaseScore, setupType: "FILTERED", trendStatus: reason },
        },
      });
    }
    // Qualified stocks will get their stock_complete event after agent enrichment
  }

  // Separate qualified from disqualified
  const qualified = preFilterResults.filter((r) => r.passes);
  const disqualified = preFilterResults.filter((r) => !r.passes);

  console.log(
    `[scan/${scanId}] Pre-filter: ${qualified.length} qualified, ${disqualified.length} disqualified ` +
    `out of ${preFilterResults.length} analyzed`
  );

  // Raise score threshold in CAUTIOUS regime
  const minScore = regime.regime === "CAUTIOUS" ? 70 : 50;

  if (qualified.length === 0) {
    // Build a helpful reason based on what happened
    let reason: string;
    if (preFilterResults.length === 0 && barsMap.size === 0) {
      reason = !marketOpen
        ? `Market is closed — broker returned no historical data for ${universe.stocks.length} candidates. Try again during market hours (Mon–Fri 9:30 AM – 4:00 PM ET).`
        : `Could not fetch price data for any of the ${universe.stocks.length} candidates. The broker may be unavailable.`;
    } else if (preFilterResults.length === 0) {
      reason = `All ${universe.stocks.length} candidates had insufficient price history (need 50+ daily bars). This typically happens outside market hours when the broker API returns limited data.`;
    } else if (disqualified.length > 0) {
      const topReasons = disqualified
        .flatMap((d) => d.disqualification.reasons)
        .reduce((acc, r) => { acc[r] = (acc[r] ?? 0) + 1; return acc; }, {} as Record<string, number>);
      const sorted = Object.entries(topReasons).sort((a, b) => b[1] - a[1]).slice(0, 3);
      const reasonList = sorted.map(([r, count]) => `${r} (${count})`).join("; ");
      reason = `${disqualified.length} stocks analyzed but none passed SEPA template + filters. Top reasons: ${reasonList}`;
    } else {
      reason = `No candidates passed the SEPA trend template. ${preFilterResults.length} stocks analyzed from a universe of ${universe.stocks.length}.`;
    }

    await completeScanRun({
      scanId,
      status: "NO_TRADE",
      regime: regime.regime,
      regimeData: JSON.stringify(regime),
      noTradeReason: reason,
      universeSize: universe.stocks.length,
      qualifiedCount: 0,
      scanDurationMs: Date.now() - pipelineStart,
    });
    pushScanEvent(scanId, {
      event: "scan.complete",
      data: { analyzed: preFilterResults.length, total: universe.stocks.length, qualified: 0 },
    });
    return;
  }

  pushScanEvent(scanId, {
    event: "scan.phase",
    data: {
      phase: "enrichment",
      message: `${qualified.length} stocks passed pre-filter. Running AI enrichment...`,
    },
  });

  // ── STEP 3: Agent enrichment (per qualified candidate) ──
  console.log(`[scan/${scanId}] Step 3: Agent enrichment for ${qualified.length} candidates...`);
  const enrichedCandidates: ScanCandidateInput[] = [];

  for (let i = 0; i < qualified.length; i++) {
    const pf = qualified[i];
    const bars = barsMap.get(pf.symbol) ?? [];
    const universeStock = universe.stocks.find((s) => s.symbol === pf.symbol);

    pushScanEvent(scanId, {
      event: "scan.analyzing",
      data: { symbol: pf.symbol, progress: i, total: qualified.length },
    });

    let agentResult: AgentEnrichmentResult | null = null;
    if (hermesApiUrl() && hermesApiKey()) {
      try {
        agentResult = await enrichWithAgent(scanId, pf, regime);
      } catch (err) {
        console.warn(`[scan/${scanId}] Agent enrichment failed for ${pf.symbol}:`, err);
      }
    }

    // ── STEP 4: Post-processing (deterministic) ──
    const tvPoints = tvConsensusPoints(agentResult?.tvConsensus);
    const fundPoints = fundamentalPoints(
      agentResult?.epsGrowth !== undefined
        ? { epsGrowth: agentResult.epsGrowth, revenueGrowth: agentResult.revenueGrowth }
        : undefined
    );

    const multiScan = (universeStock?.sources.length ?? 0) > 1;
    const compositeScore = computeCompositeScore(
      pf.baseScore.totalBaseScore,
      tvPoints,
      fundPoints,
      multiScan
    );

    if (compositeScore < minScore) {
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol: pf.symbol, index: i, progress: i + 1, total: qualified.length,
          result: { symbol: pf.symbol, score: compositeScore, setupType: agentResult?.setupType ?? "NONE", trendStatus: "Below score threshold" },
        },
      });
      continue;
    }

    const volumeSignal = classifyVolumeSignal(bars);
    const actionQueue = classifyActionQueue({
      score: compositeScore,
      distanceToPivotPct: agentResult?.distanceToPivot ?? null,
      volumeRatio: pf.volumeRatio,
      rsi: pf.rsi14,
      earningsDays: agentResult?.earningsDays ?? null,
      priceBelowSma50: pf.price < pf.sma50,
      failedBreakout: false,
    });

    const candidate: ScanCandidateInput = {
      symbol: pf.symbol,
      companyName: agentResult?.companyName,
      score: compositeScore,
      rank: enrichedCandidates.length + 1,
      setupType: agentResult?.setupType ?? "NONE",
      currentPrice: pf.price,
      entryZone: agentResult?.entryZone,
      stopArea: agentResult?.stopArea,
      targetArea: agentResult?.targetArea,
      rewardToRisk: agentResult?.rewardToRisk,
      volumeSignal,
      relativeStrength: pf.relativeStrength,
      sector: agentResult?.sector,
      earningsDays: agentResult?.earningsDays,
      scansMatched: universeStock?.sources,
      riskNote: agentResult?.riskNote,
      trendStatus: agentResult?.trendDescription,
      actionQueue,
      baseScore: pf.baseScore.totalBaseScore,
      sepaPassCount: pf.sepa.passCount,
      pivotPrice: agentResult?.pivotPrice,
      distanceToPivot: agentResult?.distanceToPivot,
      setupReasoning: agentResult?.setupReasoning,
    };

    enrichedCandidates.push(candidate);
    await insertSingleCandidate(scanId, candidate);

    pushScanEvent(scanId, {
      event: "scan.stock_complete",
      data: {
        symbol: pf.symbol,
        index: i,
        progress: i + 1,
        total: qualified.length,
        result: {
          symbol: pf.symbol,
          companyName: candidate.companyName,
          score: compositeScore,
          setupType: candidate.setupType,
          currentPrice: candidate.currentPrice,
          entryZone: candidate.entryZone,
          stopArea: candidate.stopArea,
          targetArea: candidate.targetArea,
          rewardToRisk: candidate.rewardToRisk,
          volumeSignal: candidate.volumeSignal,
          relativeStrength: candidate.relativeStrength,
          sector: candidate.sector,
          earningsDays: candidate.earningsDays,
          riskNote: candidate.riskNote,
          trendStatus: candidate.trendStatus,
          actionQueue: candidate.actionQueue,
          baseScore: candidate.baseScore,
          sepaPassCount: candidate.sepaPassCount,
        },
      },
    });
  }

  // Re-rank by score descending
  enrichedCandidates.sort((a, b) => b.score - a.score);
  enrichedCandidates.forEach((c, i) => { c.rank = i + 1; });

  // Complete the scan
  const status = enrichedCandidates.length > 0 ? "COMPLETED" as const : "NO_TRADE" as const;
  await completeScanRun({
    scanId,
    status,
    regime: regime.regime,
    regimeData: JSON.stringify(regime),
    noTradeReason: status === "NO_TRADE" ? `No candidates scored >= ${minScore}` : undefined,
    qualifiedCount: qualified.length,
    scanDurationMs: Date.now() - pipelineStart,
    candidates: [], // Already inserted individually
  });

  pushScanEvent(scanId, {
    event: "scan.complete",
    data: {
      analyzed: qualified.length,
      total: universe.stocks.length,
      qualified: enrichedCandidates.length,
    },
  });

  console.log(
    `[scan/${scanId}] Pipeline done in ${Date.now() - pipelineStart}ms. ` +
    `${enrichedCandidates.length} candidates (${enrichedCandidates.filter((c) => c.actionQueue === "ACTIONABLE").length} actionable)`
  );
}

/* ── Agent Enrichment (Step 3 — per stock) ─────────────── */

interface AgentEnrichmentResult {
  tvConsensus?: string;
  companyName?: string;
  setupType: string;
  setupReasoning?: string;
  entryZone?: string;
  stopArea?: string;
  targetArea?: string;
  rewardToRisk?: number;
  sector?: string;
  earningsDays?: number;
  epsGrowth?: number;
  revenueGrowth?: number;
  riskNote?: string;
  trendDescription?: string;
  pivotPrice?: number;
  distanceToPivot?: number;
}

async function enrichWithAgent(
  scanId: string,
  pf: PreFilterResult,
  regime: RegimeAssessment
): Promise<AgentEnrichmentResult | null> {
  const sym = pf.symbol;
  const prompt = buildEnrichmentPrompt(pf, regime);

  const ac = new AbortController();
  const timeout = AbortSignal.timeout(PER_STOCK_TIMEOUT_MS);
  timeout.addEventListener("abort", () => ac.abort(timeout.reason), { once: true });

  let resp: Response;
  try {
    resp = await fetch(`${hermesApiUrl()}/chat/completions`, {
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
            content: `You are evaluating a pre-qualified swing trade candidate for the Altoguarda system.
The orchestrator has already computed base scores and SEPA template checks.
Your job is to ADD qualitative assessment using momentum-mcp tools.

RULES:
- Call get_tv_analysis for the daily timeframe — report the consensus.
- Call get_fundamentals — report EPS growth, sector, earnings date.
- Classify the setup: VCP | PULLBACK | BREAKOUT | RS_LEADER | NONE.
- Provide entry zone, stop level, and target with reasoning.
- If a tool fails, continue with available data.
- Return ONLY a JSON object. No markdown fences, no explanation.`,
          },
          { role: "user", content: prompt },
        ],
        stream: true,
      }),
      signal: ac.signal,
    });
  } catch (err) {
    console.error(`[scan/${scanId}] [${sym}] Fetch failed:`, err instanceof Error ? err.message : err);
    return null;
  }

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    console.error(`[scan/${scanId}] [${sym}] Agent error: ${resp.status} ${body.slice(0, 200)}`);
    return null;
  }

  // Parse streaming response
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
        if (trimmed.startsWith(":") || trimmed.startsWith("event:")) continue;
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
                symbol: sym,
              },
            });
            continue;
          }

          const delta = chunk.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            // Periodic UI update
            if (fullText.length % 100 < (delta as string).length) {
              pushScanEvent(scanId, {
                event: "scan.writing",
                data: { text: delta, symbol: sym },
              });
            }
          }
        } catch {
          // Skip unparseable
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("abort") || msg.includes("timeout")) {
      console.warn(`[scan/${scanId}] [${sym}] Timed out after ${PER_STOCK_TIMEOUT_MS / 1000}s`);
    } else {
      console.error(`[scan/${scanId}] [${sym}] Stream error:`, msg);
    }
  } finally {
    reader.releaseLock();
  }

  return parseEnrichmentResult(fullText, sym);
}

function buildEnrichmentPrompt(pf: PreFilterResult, regime: RegimeAssessment): string {
  const sepaDetail = pf.sepa.criteria
    .map((c) => `  ${c.passes ? "✅" : "❌"} ${c.label}: ${c.actual} (${c.threshold})`)
    .join("\n");

  return `Analyze ${pf.symbol} as a swing trade candidate.

PRE-COMPUTED DATA (verified by deterministic scoring):
  Price: $${pf.price.toFixed(2)}
  Base Score: ${pf.baseScore.totalBaseScore}/55
  RSI(14): ${pf.rsi14.toFixed(1)}
  Relative Strength vs SPY: ${pf.relativeStrength}
  Volume Ratio (5d/50d): ${pf.volumeRatio.toFixed(2)}x
  SEPA Template: ${pf.sepa.passCount}/8
${sepaDetail}

  Market Regime: ${regime.regime} — ${regime.scanGuidance}

YOUR TASKS:
1. Call get_tv_analysis("${pf.symbol}", "1d") — report the consensus
2. Call get_fundamentals("${pf.symbol}") — report EPS growth, P/E, sector, earnings date
3. Classify setup: VCP | PULLBACK | BREAKOUT | RS_LEADER | NONE
4. Provide entry zone, stop level, target with reasoning
5. Identify the pivot/breakout price and distance from current price

Return ONLY this JSON:
{
  "tvConsensus": "STRONG_BUY|BUY|NEUTRAL|SELL|STRONG_SELL",
  "companyName": "...",
  "setupType": "VCP|PULLBACK|BREAKOUT|RS_LEADER|NONE",
  "setupReasoning": "Why this setup classification",
  "entryZone": "$X-$Y",
  "stopArea": "$Z",
  "targetArea": "$W",
  "rewardToRisk": 2.5,
  "sector": "Technology",
  "earningsDays": 45,
  "epsGrowth": 25.0,
  "revenueGrowth": 15.0,
  "riskNote": "Key risk to watch",
  "trendDescription": "One-line trend assessment",
  "pivotPrice": 146.20,
  "distanceToPivot": -2.7
}`;
}

function parseEnrichmentResult(text: string, symbol: string): AgentEnrichmentResult | null {
  // Try flexible JSON extraction
  let jsonMatch = text.match(/\{[\s\S]*"setupType"[\s\S]*\}/);
  if (!jsonMatch) jsonMatch = text.match(/\{[\s\S]*"tvConsensus"[\s\S]*\}/);
  if (!jsonMatch) jsonMatch = text.match(/\{[\s\S]*"sector"[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn(`[scan] [${symbol}] No JSON found in ${text.length} chars of agent response`);
    return null;
  }

  try {
    const data = JSON.parse(jsonMatch[0]);
    return {
      tvConsensus: data.tvConsensus,
      companyName: data.companyName,
      setupType: data.setupType ?? "NONE",
      setupReasoning: data.setupReasoning,
      entryZone: data.entryZone,
      stopArea: data.stopArea,
      targetArea: data.targetArea,
      rewardToRisk: typeof data.rewardToRisk === "number" ? data.rewardToRisk : undefined,
      sector: data.sector,
      earningsDays: typeof data.earningsDays === "number" ? data.earningsDays : undefined,
      epsGrowth: typeof data.epsGrowth === "number" ? data.epsGrowth : undefined,
      revenueGrowth: typeof data.revenueGrowth === "number" ? data.revenueGrowth : undefined,
      riskNote: data.riskNote,
      trendDescription: data.trendDescription,
      pivotPrice: typeof data.pivotPrice === "number" ? data.pivotPrice : undefined,
      distanceToPivot: typeof data.distanceToPivot === "number" ? data.distanceToPivot : undefined,
    };
  } catch (err) {
    console.warn(`[scan] [${symbol}] Failed to parse enrichment JSON:`, err);
    return null;
  }
}
