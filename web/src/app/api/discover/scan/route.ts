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
  addCandidate,
  getActiveCandidates,
  invalidateBrokenCandidates,
  updateTradePlan,
  markExecuted,
} from "@/lib/services/candidate-service";
import { createProposal, approveProposal } from "@/lib/services/proposal-service";
import { computePositionSize } from "@/lib/services/risk-engine";
import {
  evaluateInvalidation,
  reasonSummary,
} from "@/lib/services/discover-invalidation";
import { autoPromoteNearPivot } from "@/lib/services/discover-auto-promote";
import {
  buildCandidateUniverse,
  buildByosUniverse,
  filterExcludedAssets,
  SPY_SYMBOL,
} from "@/lib/services/universe-builder";
import {
  runPreFilter,
  computeCompositeScore,
  tvConsensusPoints,
  fundamentalPoints,
  classifyActionQueue,
  classifyVolumeSignal,
  detectActionablePivot,
  detectSetupType,
  MAX_ABS_PIVOT_DISTANCE_PCT,
  buildDeterministicExplanation,
  type PreFilterResult,
} from "@/lib/services/scoring-engine";
import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";
import type { RegimeAssessment } from "@/app/api/market/regime/route";
import { getResolvedConfig } from "@/lib/services/trading-plan-service";
import { isProfileComplete } from "@/lib/trader-profile";
import { getTemplateById, isMechanical } from "@/lib/strategy-templates";
import type { AutomationLevel, ByosConfig } from "@/types/trading";
import type { ThresholdProfile } from "@/lib/threshold-profile";
import {
  createScanStream,
  pushScanEvent,
} from "@/lib/scan-events";
import {
  AGENT_TIMEOUT_CIRCUIT_BREAKER,
  AgentEnrichmentTimeoutError,
  EVALUATE_CANDIDATE_SYSTEM_PROMPT,
  PER_STOCK_TIMEOUT_MS,
  buildEnrichmentPrompt,
  buildByosEnrichmentPrompt,
  isAgentTimeoutError,
  parseEnrichmentResult,
  resolveCandidateExplanation,
  type AgentEnrichmentResult,
  type EnrichmentStrategyContext,
  type EnrichmentTraderContext,
} from "@/lib/services/candidate-enrichment";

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
  // Forward caller auth (cookie and/or API key). Cron uses x-api-key only —
  // without it, /api/market/regime returns 401 JSON and regime.regime is undefined.
  let regime: RegimeAssessment | null = null;
  try {
    const baseUrl =
      process.env.INTERNAL_APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "http://127.0.0.1:3000";
    const regimeHeaders: Record<string, string> = {};
    const cookie = _req.headers.get("cookie");
    const apiKey =
      _req.headers.get("x-api-key") ||
      (_req.headers.get("authorization")?.startsWith("Bearer ")
        ? _req.headers.get("authorization")!.slice(7)
        : null);
    if (cookie) regimeHeaders.cookie = cookie;
    if (apiKey) regimeHeaders["x-api-key"] = apiKey;

    const regimeResp = await fetch(`${baseUrl}/api/market/regime`, {
      headers: regimeHeaders,
    });
    const body = (await regimeResp.json()) as Partial<RegimeAssessment> & {
      error?: string;
    };
    if (
      regimeResp.ok &&
      body?.regime &&
      ["RISK_ON", "MODERATE", "CAUTIOUS", "OFF"].includes(body.regime)
    ) {
      regime = body as RegimeAssessment;
    } else {
      console.warn(
        "[discover/scan] Regime endpoint unusable:",
        regimeResp.status,
        body?.error ?? body?.regime
      );
      regime = null;
    }
  } catch (err) {
    console.warn("[discover/scan] Regime fetch failed:", err);
    regime = null;
  }

  if (!regime) {
    const run = await createScanRun("user", {
      regime: "OFF",
      regimeData: "Regime snapshot unavailable",
    });
    await completeScanRun({
      scanId: run.scanId,
      status: "NO_TRADE",
      regime: "OFF",
      regimeData: "Regime snapshot unavailable",
      noTradeReason: "Regime snapshot is unavailable. No scan performed.",
      scanDurationMs: 0,
    });
    return NextResponse.json({
      scanId: run.scanId,
      status: "NO_TRADE",
      message: "Regime snapshot is unavailable — no scan performed.",
      regime: "OFF",
    });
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
  // Immediate event so UI leaves "Starting…" before universe build finishes
  pushScanEvent(run.scanId, {
    event: "scan.phase",
    data: {
      phase: "universe",
      message: marketOpen
        ? `Regime ${(regime.regime ?? "MODERATE").replace("_", " ")} — fetching movers & most-active…`
        : marketMessage || "Market closed — building fallback universe…",
      regime: regime.regime,
      marketOpen,
      inputs: {
        movers: true,
        mostActive: true,
        existingPipeline: true,
        entryTemplate: "strategy-aware",
        barsLookback: "252d",
      },
    },
  });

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

  let strategyCtx: EnrichmentStrategyContext | undefined;
  let traderCtx: EnrichmentTraderContext | undefined;
  let thresholds: ThresholdProfile | undefined;
  let planSymbols: string[] = [];
  let planStrategy = "MOMENTUM_BREAKOUT";
  let templateLabel = "Trend Template";
  let automationLevel: AutomationLevel = "assisted";
  let byosConfig: ByosConfig | null = null;
  try {
    const resolved = await getResolvedConfig();
    thresholds = resolved.thresholds;
    planSymbols = resolved.plan?.symbols ?? [];
    planStrategy = resolved.plan?.strategy ?? "MOMENTUM_BREAKOUT";
    if (resolved.plan?.strategy) {
      const tmpl = getTemplateById(resolved.plan.strategy);
      strategyCtx = { name: tmpl.name, preferredSetups: tmpl.preferredSetups };
      templateLabel = tmpl.templateLabel;
    }
    automationLevel = resolved.plan?.automationLevel ?? "assisted";
    byosConfig = resolved.plan?.byosConfig ?? null;
    if (isProfileComplete(resolved.plan?.traderProfile)) {
      traderCtx = {
        experienceLevel: resolved.plan.traderProfile.experienceLevel,
        capitalAmount: resolved.plan.traderProfile.capitalAmount,
        riskAppetite: resolved.plan.traderProfile.riskAppetite,
      };
    }
  } catch { /* proceed without strategy context */ }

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
    data: {
      phase: "universe",
      message: planSymbols.length > 0
        ? `Scanning ${planSymbols.length} symbols from your trading plan...`
        : marketOpen
          ? "Fetching market movers and most active stocks..."
          : "Building universe from strategy template (market closed)...",
    },
  });

  const mechanicalMode = isMechanical(automationLevel);
  const universe = mechanicalMode && byosConfig?.rules?.length
    ? await buildByosUniverse(scanId, byosConfig)
    : await buildCandidateUniverse(broker, {
        symbols: planSymbols,
        strategy: planStrategy,
      });
  // Reconcile active candidates with plan scope
  try {
    const activePipeline = await getActiveCandidates();
    const planSet = new Set(planSymbols.map((s) => s.toUpperCase()));

    if (planSymbols.length > 0) {
      // Plan-scoped: invalidate candidates for symbols removed from plan
      const outOfPlan = activePipeline
        .map((c) => c.symbol.toUpperCase())
        .filter((sym) => !planSet.has(sym));
      if (outOfPlan.length > 0) {
        await invalidateBrokenCandidates(outOfPlan, "removed_from_plan");
        console.log(`[scan/${scanId}] Invalidated ${outOfPlan.length} out-of-plan candidates: ${outOfPlan.join(", ")}`);
      }
    } else {
      // No plan: re-add existing active candidates for re-scoring
      const seen = new Set(universe.stocks.map((s) => s.symbol.toUpperCase()));
      const existingSymbols = activePipeline
        .map((c) => c.symbol.toUpperCase())
        .filter((sym) => !seen.has(sym));
      const excluded = await filterExcludedAssets(existingSymbols, broker);
      for (const sym of existingSymbols) {
        if (excluded.has(sym)) continue;
        seen.add(sym);
        universe.stocks.push({
          symbol: sym,
          source: "existing",
          sources: ["existing"],
        });
      }
      if (excluded.size > 0) {
        console.log(`[scan/${scanId}] Excluded ${excluded.size} non-stock existing candidates: ${[...excluded].join(", ")}`);
      }
    }
  } catch (err) {
    console.warn(`[scan/${scanId}] Could not reconcile active pipeline:`, err);
  }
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

  // 2d. Pre-filter — SEPA for template strategies, pass-through for mechanical
  const preFilterResults: PreFilterResult[] = [];

  if (mechanicalMode) {
    // Mechanical: agent already screened. Compute base scores for ranking but don't gate.
    console.log(`[scan/${scanId}] Step 2d: Mechanical mode — scoring ${universe.stocks.length} agent-screened stocks...`);
    pushScanEvent(scanId, {
      event: "scan.phase",
      data: { phase: "sepa", message: `Scoring ${barsFetched} agent-screened stocks...` },
    });
    for (let idx = 0; idx < universe.stocks.length; idx++) {
      const stock = universe.stocks[idx];
      const bars = barsMap.get(stock.symbol) ?? [];
      if (bars.length < 20) {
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
      // Run pre-filter to get base score and technical data, but force passes=true
      const result = runPreFilter(stock.symbol, bars, spyBars, null, {
        ...(thresholds ? {
          minSwingPrice: thresholds.minSwingPrice,
          minAvgVolume50: thresholds.minAvgVolume50,
          earningsBlackoutDays: thresholds.earningsBlackoutDays,
          sepaPassThreshold: 0,
        } : { sepaPassThreshold: 0 }),
        strategyId: planStrategy,
      });
      preFilterResults.push({ ...result, passes: true });
    }
  } else {
    // Template strategies: standard SEPA pre-filter
    console.log(`[scan/${scanId}] Step 2d: Running SEPA pre-filter...`);
    pushScanEvent(scanId, {
      event: "scan.phase",
      data: { phase: "sepa", message: `Running ${templateLabel} on ${barsFetched} stocks...` },
    });

    for (let idx = 0; idx < universe.stocks.length; idx++) {
      const stock = universe.stocks[idx];
      const bars = barsMap.get(stock.symbol) ?? [];

      if (bars.length < 50) {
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

      const result = runPreFilter(stock.symbol, bars, spyBars, null, {
        ...(thresholds ? {
          minSwingPrice: thresholds.minSwingPrice,
          minAvgVolume50: thresholds.minAvgVolume50,
          earningsBlackoutDays: thresholds.earningsBlackoutDays,
          sepaPassThreshold: thresholds.sepaPassThreshold,
        } : {}),
        strategyId: planStrategy,
      });
      preFilterResults.push(result);

      if (!result.passes) {
        const reason = result.disqualification.disqualified
          ? result.disqualification.reasons[0] ?? "Failed filters"
          : `${result.sepa.passCount}/8 criteria`;
        pushScanEvent(scanId, {
          event: "scan.stock_complete",
          data: {
            symbol: stock.symbol, index: idx, progress: idx + 1,
            total: universe.stocks.length,
            result: { symbol: stock.symbol, score: result.baseScore.totalBaseScore, setupType: "FILTERED", trendStatus: reason },
          },
        });
      }
    }
  }

  // Separate qualified from disqualified
  const qualified = preFilterResults.filter((r) => r.passes);
  const disqualified = preFilterResults.filter((r) => !r.passes);

  console.log(
    `[scan/${scanId}] Pre-filter: ${qualified.length} qualified, ${disqualified.length} disqualified ` +
    `out of ${preFilterResults.length} analyzed`
  );

  // ── D1/D4: Invalidate existing pipeline names that broke structure / floors ──
  let invalidatedCount = 0;
  try {
    const active = await getActiveCandidates();
    const existingSymbols = new Set(active.map((c) => c.symbol.toUpperCase()));
    const bySymbol = new Map(
      preFilterResults.map((r) => [r.symbol.toUpperCase(), r])
    );
    const toInvalidate: string[] = [];
    const decisions = [];

    for (const sym of existingSymbols) {
      const pf = bySymbol.get(sym);
      const bars = barsMap.get(sym) ?? [];
      const invalidationOverrides = thresholds ? {
        rsCliff: thresholds.rsCliff,
        minSwingPrice: thresholds.minSwingPrice,
        minAvgVolume50: thresholds.minAvgVolume50,
        sepaPassThreshold: thresholds.sepaPassThreshold,
      } : undefined;
      if (!pf || bars.length < 50) {
        const decision = evaluateInvalidation({
          symbol: sym,
          sepaPassCount: pf?.sepa.passCount ?? 0,
          price: pf?.price ?? 0,
          sma50: pf?.sma50 ?? 0,
          relativeStrength: pf?.relativeStrength ?? 0,
          isExistingCandidate: true,
          preFilterPassed: false,
          insufficientHistory: !pf || bars.length < 50,
          overrides: invalidationOverrides,
          strategyId: planStrategy,
        });
        decisions.push(decision);
        if (decision.invalidate) toInvalidate.push(sym);
        continue;
      }
      const decision = evaluateInvalidation({
        symbol: sym,
        sepaPassCount: pf.sepa.passCount,
        price: pf.price,
        sma50: pf.sma50,
        relativeStrength: pf.relativeStrength,
        isExistingCandidate: true,
        preFilterPassed: pf.passes,
        overrides: invalidationOverrides,
        strategyId: planStrategy,
      });
      decisions.push(decision);
      if (decision.invalidate) toInvalidate.push(sym);
    }

    if (toInvalidate.length > 0) {
      const rows = await invalidateBrokenCandidates(
        toInvalidate,
        reasonSummary(decisions.filter((d) => d.invalidate))
      );
      invalidatedCount = rows.length;
      pushScanEvent(scanId, {
        event: "scan.phase",
        data: {
          phase: "invalidate",
          message: `Invalidated ${invalidatedCount} broken pipeline candidates`,
          invalidated: invalidatedCount,
        },
      });
      console.log(
        `[scan/${scanId}] Invalidated ${invalidatedCount}: ${toInvalidate.join(", ")}`
      );
    }
  } catch (err) {
    console.warn(`[scan/${scanId}] Invalidation pass failed:`, err);
  }

  // Raise score threshold in CAUTIOUS regime (used for enrichment ranking only —
  // SEPA passers always land in the Discover pipeline / Qualified column)
  const minScore = regime.regime === "CAUTIOUS" ? 70 : 50;

  // ── Persist SEPA-qualified stocks into discover_candidates NOW ──
  // This is the table the Discover board reads. Writing only to scan_results
  // left the UI empty after the live panel closed.
  let pipelineAdded = 0;
  for (const pf of qualified) {
    const bars = barsMap.get(pf.symbol) ?? [];
    const universeStock = universe.stocks.find((s) => s.symbol === pf.symbol);
    const pivot = detectActionablePivot(bars);
    const volumeSignal = classifyVolumeSignal(bars);
    const detectedSetup = detectSetupType(bars, pivot, pf.relativeStrength);
    const explanation = buildDeterministicExplanation({
      symbol: pf.symbol,
      sepaPassCount: pf.sepa.passCount,
      baseScore: pf.baseScore.totalBaseScore,
      relativeStrength: pf.relativeStrength,
      volumeSignal,
      price: pf.price,
      sma50: pf.sma50,
      sma200: pf.sma200,
      pivotPrice: pivot?.pivotPrice,
      distanceToPivotPct: pivot?.distanceToPivotPct,
    });
    const priceHistory = bars.slice(-20).map((b) => ({
      date: (b.t ?? "").split("T")[0] || new Date().toISOString().slice(0, 10),
      close: b.c,
    }));
    try {
      await addCandidate({
        symbol: pf.symbol,
        score: pf.baseScore.totalBaseScore,
        baseScore: pf.baseScore.totalBaseScore,
        sepaPassCount: pf.sepa.passCount,
        sepaDetails: JSON.stringify(pf.sepa.criteria),
        setupType: detectedSetup,
        currentPrice: pf.price,
        pivotPrice: pivot?.pivotPrice,
        distanceToPivotPct: pivot?.distanceToPivotPct,
        volumeSignal,
        relativeStrength: pf.relativeStrength,
        explanation,
        sources: universeStock?.sources,
        lastScanId: scanId,
        priceHistory: priceHistory.length >= 2 ? priceHistory : undefined,
      });
      pipelineAdded++;
      pushScanEvent(scanId, {
        event: "scan.stock_complete",
        data: {
          symbol: pf.symbol,
          progress: pipelineAdded,
          total: qualified.length,
          pipeline: true,
          result: {
            symbol: pf.symbol,
            score: pf.baseScore.totalBaseScore,
            setupType: detectedSetup,
            baseScore: pf.baseScore.totalBaseScore,
            sepaPassCount: pf.sepa.passCount,
            trendStatus: `${detectedSetup} · ${pf.sepa.passCount}/8 criteria — queued for enrichment`,
          },
        },
      });
    } catch (err) {
      console.error(`[scan/${scanId}] Failed to add ${pf.symbol} to pipeline:`, err);
    }
  }
  pushScanEvent(scanId, {
    event: "scan.phase",
    data: {
      phase: "pipeline",
      message: `Added ${pipelineAdded} qualified stocks to pipeline. Enriching…`,
    },
  });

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
      reason = `${disqualified.length} stocks analyzed but none passed ${templateLabel} + filters. Top reasons: ${reasonList}`;
    } else {
      reason = `No candidates passed the ${templateLabel}. ${preFilterResults.length} stocks analyzed from a universe of ${universe.stocks.length}.`;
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
      data: {
        analyzed: preFilterResults.length,
        total: universe.stocks.length,
        qualified: 0,
        invalidated: invalidatedCount,
      },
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
  let consecutiveAgentTimeouts = 0;
  let agentEnrichmentDisabled = false;

  for (let i = 0; i < qualified.length; i++) {
    const pf = qualified[i];
    const bars = barsMap.get(pf.symbol) ?? [];
    const universeStock = universe.stocks.find((s) => s.symbol === pf.symbol);
    const volumeSignal = classifyVolumeSignal(bars);
    const pivot = detectActionablePivot(bars);

    pushScanEvent(scanId, {
      event: "scan.analyzing",
      data: {
        symbol: pf.symbol,
        // completed count so far; UI adds +1 for the in-flight symbol
        progress: i,
        total: qualified.length,
        index: i + 1,
      },
    });

    let agentResult: AgentEnrichmentResult | null = null;
    if (
      !agentEnrichmentDisabled &&
      hermesApiUrl() &&
      hermesApiKey()
    ) {
      try {
        agentResult = await enrichWithAgent(scanId, pf, regime, {
          pivotPrice: pivot?.pivotPrice,
          distanceToPivotPct: pivot?.distanceToPivotPct,
          volumeSignal,
        }, strategyCtx, traderCtx, mechanicalMode ? byosConfig?.rules : undefined);
        consecutiveAgentTimeouts = 0;
      } catch (err) {
        if (isAgentTimeoutError(err)) {
          consecutiveAgentTimeouts += 1;
          console.warn(
            `[scan/${scanId}] Agent timeout for ${pf.symbol} ` +
              `(${consecutiveAgentTimeouts}/${AGENT_TIMEOUT_CIRCUIT_BREAKER})`
          );
          if (consecutiveAgentTimeouts >= AGENT_TIMEOUT_CIRCUIT_BREAKER) {
            agentEnrichmentDisabled = true;
            console.warn(
              `[scan/${scanId}] Agent enrichment circuit open after ` +
                `${AGENT_TIMEOUT_CIRCUIT_BREAKER} consecutive timeouts — ` +
                `remaining symbols use deterministic fallback only`
            );
            pushScanEvent(scanId, {
              event: "scan.phase",
              data: {
                phase: "enrichment",
                message:
                  "Agent enrichment timed out repeatedly — finishing with deterministic explanations",
              },
            });
          }
        } else {
          consecutiveAgentTimeouts = 0;
          console.warn(
            `[scan/${scanId}] Agent enrichment failed for ${pf.symbol}:`,
            err
          );
        }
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
    const detectedFallback = detectSetupType(bars, pivot, pf.relativeStrength);
    const candidateSetupType = agentResult?.setupType && agentResult.setupType !== "NONE"
      ? agentResult.setupType
      : detectedFallback;
    const compositeScore = computeCompositeScore(
      pf.baseScore.totalBaseScore,
      tvPoints,
      fundPoints,
      multiScan,
      candidateSetupType,
      planStrategy,
    );

    // Prefer agent pivot only when within the actionable distance floor;
    // otherwise keep deterministic actionable pivot (or clear).
    const agentDist = agentResult?.distanceToPivot;
    const agentPivotOk =
      agentResult?.pivotPrice != null &&
      agentDist != null &&
      Number.isFinite(agentDist) &&
      Math.abs(agentDist) <= MAX_ABS_PIVOT_DISTANCE_PCT;
    const pivotPrice = agentPivotOk
      ? agentResult!.pivotPrice
      : pivot?.pivotPrice;
    const distanceToPivot = agentPivotOk
      ? agentDist!
      : (pivot?.distanceToPivotPct ?? null);

    const actionQueue = classifyActionQueue({
      score: compositeScore,
      distanceToPivotPct: distanceToPivot,
      volumeRatio: pf.volumeRatio,
      rsi: pf.rsi14,
      earningsDays: agentResult?.earningsDays ?? null,
      priceBelowSma50: pf.price < pf.sma50,
      failedBreakout: false,
      overrides: thresholds ? {
        actionableScoreGate: thresholds.actionableScoreGate,
        settingUpScoreGate: thresholds.settingUpScoreGate,
        earlyStageScoreGate: thresholds.earlyStageScoreGate,
      } : undefined,
      strategyId: planStrategy,
      setupType: candidateSetupType,
      priceBelowSma200: pf.sma200 > 0 && pf.price < pf.sma200,
    });

    // Always keep SEPA-qualified names in the pipeline; enrichment upgrades the card.
    // minScore only gates scan_results / "actionable-ready" provenance, not Qualified.
    const pipelineScore = Math.max(compositeScore, pf.baseScore.totalBaseScore);
    const deterministicExplanation = buildDeterministicExplanation({
      symbol: pf.symbol,
      sepaPassCount: pf.sepa.passCount,
      baseScore: pf.baseScore.totalBaseScore,
      relativeStrength: pf.relativeStrength,
      volumeSignal,
      price: pf.price,
      sma50: pf.sma50,
      sma200: pf.sma200,
      pivotPrice,
      distanceToPivotPct: distanceToPivot,
    });
    const explanation = resolveCandidateExplanation(
      agentResult,
      deterministicExplanation
    );

    const candidate: ScanCandidateInput = {
      symbol: pf.symbol,
      companyName: agentResult?.companyName,
      score: pipelineScore,
      rank: enrichedCandidates.length + 1,
      setupType: agentResult?.setupType ?? detectedFallback,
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
      trendStatus: agentResult?.trendDescription ?? `${pf.sepa.passCount}/8 criteria`,
      actionQueue,
      baseScore: pf.baseScore.totalBaseScore,
      sepaPassCount: pf.sepa.passCount,
      pivotPrice,
      distanceToPivot: distanceToPivot ?? undefined,
      setupReasoning: explanation,
    };

    enrichedCandidates.push(candidate);

    // Update Discover pipeline card with enrichment (or deterministic fallback)
    const priceHistory = bars.slice(-20).map((b) => ({
      date: (b.t ?? "").split("T")[0] || new Date().toISOString().slice(0, 10),
      close: b.c,
    }));
    try {
      const insertedCandidate = await addCandidate({
        symbol: candidate.symbol,
        companyName: candidate.companyName,
        score: pipelineScore,
        baseScore: candidate.baseScore,
        sepaPassCount: candidate.sepaPassCount,
        sepaDetails: JSON.stringify(pf.sepa.criteria),
        setupType: candidate.setupType,
        currentPrice: candidate.currentPrice,
        pivotPrice: candidate.pivotPrice,
        distanceToPivotPct: candidate.distanceToPivot,
        volumeSignal: candidate.volumeSignal,
        relativeStrength: candidate.relativeStrength,
        explanation,
        setupReasoning: candidate.setupReasoning,
        sector: candidate.sector,
        earningsDays: candidate.earningsDays,
        riskNote: candidate.riskNote,
        sources: universeStock?.sources,
        lastScanId: scanId,
        priceHistory: priceHistory.length >= 2 ? priceHistory : undefined,
        ...(mechanicalMode ? { stage: "ACTIONABLE" as const } : {}),
      });

      if (mechanicalMode && insertedCandidate?.id) {
        const byosRule = byosConfig?.rules?.[0];
        const profitPct = byosRule?.profitTarget ?? 1.0;
        const stopPct = byosRule?.stopLoss ?? 1.0;
        const entryPrice = pf.price;
        const targetPrice = +(entryPrice * (1 + profitPct / 100)).toFixed(2);
        const stopPrice = +(entryPrice * (1 - stopPct / 100)).toFixed(2);
        await updateTradePlan(insertedCandidate.id, {
          entry: `$${entryPrice.toFixed(2)}`,
          stop: `$${stopPrice.toFixed(2)}`,
          target: `$${targetPrice.toFixed(2)}`,
          rewardRisk: +(profitPct / stopPct).toFixed(2),
        });

        // Inline proposal + auto-approve for mechanical candidates
        try {
          const broker = getBroker();
          const balances = await broker.getBalances();
          const sizing = computePositionSize({ equity: balances.equity, entryPrice, stopPrice });
          const proposal = await createProposal({
            symbol: pf.symbol,
            companyName: candidate.companyName ?? undefined,
            side: "BUY",
            setupType: candidate.setupType || "SEPA",
            entryPrice,
            stopPrice,
            targetPrice,
            quantity: sizing.quantity,
            rationale: explanation || "Mechanical strategy: agent-screened candidate",
            discoverCandidateId: insertedCandidate.id,
            analysisMetadata: { source: "discover_mechanical_scan", discoverCandidateId: insertedCandidate.id },
          });
          await markExecuted(insertedCandidate.id);

          if (
            proposal.riskGateDecision !== "BLOCK" &&
            process.env.PAPER_AUTO_APPROVE === "true" &&
            (process.env.TRADING_MODE ?? "PAPER").toUpperCase() === "PAPER"
          ) {
            try {
              const approvalResult = await approveProposal(proposal.proposalId, "mechanical-scan-auto");
              if (approvalResult.success) {
                console.log(`[scan/${scanId}] ${pf.symbol}: proposal auto-approved, orders submitted`);
              } else {
                console.log(`[scan/${scanId}] ${pf.symbol}: auto-approve declined: ${approvalResult.error}`);
              }
            } catch (approveErr) {
              console.warn(`[scan/${scanId}] ${pf.symbol}: auto-approve failed:`, approveErr);
            }
          }
        } catch (proposalErr) {
          console.warn(`[scan/${scanId}] ${pf.symbol}: inline proposal failed:`, proposalErr);
        }
      }
    } catch (err) {
      console.error(`[scan/${scanId}] Pipeline update failed for ${pf.symbol}:`, err);
    }

    // scan_results keeps full scan provenance (optional score gate)
    if (compositeScore >= minScore) {
      await insertSingleCandidate(scanId, candidate);
    }

    pushScanEvent(scanId, {
      event: "scan.stock_complete",
      data: {
        symbol: pf.symbol,
        index: i,
        progress: i + 1,
        total: qualified.length,
        pipeline: true,
        result: {
          symbol: pf.symbol,
          companyName: candidate.companyName,
          score: pipelineScore,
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

  // Auto-promote Qualified → On Deck when within 10% of pivot (skip for mechanical — already ACTIONABLE)
  let autoPromoted = 0;
  if (!mechanicalMode) try {
    const promoted = await autoPromoteNearPivot();
    autoPromoted = promoted.length;
    if (autoPromoted > 0) {
      pushScanEvent(scanId, {
        event: "scan.phase",
        data: {
          phase: "auto-promote",
          message: `Auto-promoted ${autoPromoted} to On Deck (≤10% of pivot)`,
          symbols: promoted.map((p) => p.symbol),
        },
      });
      console.log(
        `[scan/${scanId}] Auto-promoted ${autoPromoted}: ${promoted.map((p) => p.symbol).join(", ")}`
      );
    }
  } catch (err) {
    console.warn(`[scan/${scanId}] Auto-promote failed:`, err);
  }

  // Complete the scan — pipeline board uses discover_candidates (pipelineAdded)
  const landed = Math.max(pipelineAdded, enrichedCandidates.length);
  const status = landed > 0 ? ("COMPLETED" as const) : ("NO_TRADE" as const);
  await completeScanRun({
    scanId,
    status,
    regime: regime.regime,
    regimeData: JSON.stringify(regime),
    noTradeReason:
      status === "NO_TRADE"
        ? `No stocks passed ${templateLabel} from ${universe.stocks.length} analyzed`
        : undefined,
    qualifiedCount: landed,
    scanDurationMs: Date.now() - pipelineStart,
    candidates: [], // Already upserted into discover_candidates
  });

  pushScanEvent(scanId, {
    event: "scan.complete",
    data: {
      analyzed: qualified.length,
      total: universe.stocks.length,
      pipelineAdded: landed,
      qualified: landed,
      invalidated: invalidatedCount,
      autoPromoted,
    },
  });

  console.log(
    `[scan/${scanId}] Pipeline done in ${Date.now() - pipelineStart}ms. ` +
    `${landed} in discover_candidates (${enrichedCandidates.length} enriched), ` +
    `invalidated=${invalidatedCount}, autoPromoted=${autoPromoted}`
  );
}

/* ── Agent Enrichment (Step 3 — per stock) ─────────────── */

async function enrichWithAgent(
  scanId: string,
  pf: PreFilterResult,
  regime: RegimeAssessment,
  pivotCtx: {
    pivotPrice?: number;
    distanceToPivotPct?: number | null;
    volumeSignal?: string;
  },
  strategy?: EnrichmentStrategyContext,
  trader?: EnrichmentTraderContext,
  byosRules?: import("@/types/trading").ByosRule[],
): Promise<AgentEnrichmentResult | null> {
  const sym = pf.symbol;
  const prompt = byosRules?.length
    ? buildByosEnrichmentPrompt(pf, regime, byosRules, pivotCtx)
    : buildEnrichmentPrompt(pf, regime, pivotCtx, strategy, trader);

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
            content: EVALUATE_CANDIDATE_SYSTEM_PROMPT,
          },
          { role: "user", content: prompt },
        ],
        stream: true,
      }),
      signal: ac.signal,
    });
  } catch (err) {
    if (isAgentTimeoutError(err)) {
      throw new AgentEnrichmentTimeoutError(sym, PER_STOCK_TIMEOUT_MS);
    }
    console.error(
      `[scan/${scanId}] [${sym}] Fetch failed:`,
      err instanceof Error ? err.message : err
    );
    return null;
  }

  if (!resp.ok || !resp.body) {
    const body = await resp.text().catch(() => "");
    console.error(
      `[scan/${scanId}] [${sym}] Agent error: ${resp.status} ${body.slice(0, 200)}`
    );
    return null;
  }

  // Parse streaming response
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let fullText = "";
  let timedOut = false;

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
    if (isAgentTimeoutError(err)) {
      timedOut = true;
      console.warn(
        `[scan/${scanId}] [${sym}] Timed out after ${PER_STOCK_TIMEOUT_MS / 1000}s`
      );
    } else {
      console.error(
        `[scan/${scanId}] [${sym}] Stream error:`,
        err instanceof Error ? err.message : String(err)
      );
    }
  } finally {
    reader.releaseLock();
  }

  if (timedOut) {
    throw new AgentEnrichmentTimeoutError(sym, PER_STOCK_TIMEOUT_MS);
  }

  return parseEnrichmentResult(fullText, sym);
}
