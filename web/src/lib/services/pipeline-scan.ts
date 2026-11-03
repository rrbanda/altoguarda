/**
 * Pipeline Scan — nightly scan that populates the Discover pipeline.
 *
 * This replaces the "one-shot scan" approach. Instead of producing a
 * disposable ranked list, it:
 *   1. Builds a universe and runs SEPA pre-filter (deterministic)
 *   2. Adds new qualifying stocks to the WATCHLIST
 *   3. Updates existing candidates with fresh scores
 *   4. Flags candidates whose SEPA template broke (invalidation)
 *   5. Queues candidates for agent enrichment (explanation)
 *
 * Called by: POST /api/discover/scan (on demand) and nightly cron.
 *
 * Refs: feature-discovery.md §2.1, scoring-engine.ts, universe-builder.ts
 */

import { getBroker } from "@/lib/broker";
import type { Bar } from "@/lib/broker/types";
import {
  buildCandidateUniverse,
  SPY_SYMBOL,
  type UniverseStock,
} from "./universe-builder";
import {
  runPreFilter,
  classifyVolumeSignal,
  detectActionablePivot,
  buildDeterministicExplanation,
  tvConsensusPoints,
  fundamentalPoints,
  computeCompositeScore,
  type PreFilterResult,
} from "./scoring-engine";
import {
  addCandidate,
  getActiveCandidates,
  invalidateBrokenCandidates,
  type CandidateInput,
} from "./candidate-service";
import {
  createScanRun,
  completeScanRun,
} from "./discovery-service";

/* ── Types ──────────────────────────────────────────────── */

export interface PipelineScanResult {
  scanId: string;
  added: number;
  updated: number;
  invalidated: number;
  universeSize: number;
  qualifiedCount: number;
  durationMs: number;
  errors: string[];
}

export type ScanProgressCallback = (event: {
  phase: string;
  message: string;
  progress?: number;
  total?: number;
  symbol?: string;
}) => void;

/* ── Pipeline ──────────────────────────────────────────── */

export async function runPipelineScan(
  triggeredBy: string,
  onProgress?: ScanProgressCallback
): Promise<PipelineScanResult> {
  const start = Date.now();
  const broker = getBroker();
  const errors: string[] = [];
  let added = 0;
  let updated = 0;
  let invalidated = 0;

  // Create a scan run record for provenance
  const run = await createScanRun(triggeredBy);

  // ── Step 1: Build universe ────────────────────────────
  onProgress?.({ phase: "universe", message: "Building candidate universe..." });

  const universe = await buildCandidateUniverse();
  onProgress?.({
    phase: "universe",
    message: `Found ${universe.stocks.length} candidates from ${universe.meta.moversCount} movers + ${universe.meta.activeCount} active`,
  });

  // Also re-scan existing watchlist symbols
  const existingCandidates = await getActiveCandidates();
  const existingSymbols = new Set(existingCandidates.map((c) => c.symbol));
  const allSymbols = new Map<string, UniverseStock>();

  for (const s of universe.stocks) {
    allSymbols.set(s.symbol, s);
  }
  for (const c of existingCandidates) {
    if (!allSymbols.has(c.symbol)) {
      allSymbols.set(c.symbol, { symbol: c.symbol, source: "existing", sources: ["existing"] });
    }
  }

  // ── Step 2: Fetch bars ────────────────────────────────
  onProgress?.({ phase: "bars", message: `Fetching price data for ${allSymbols.size} stocks...` });

  const barsStart = new Date();
  barsStart.setMonth(barsStart.getMonth() - 18);
  const barsStartStr = barsStart.toISOString().split("T")[0];

  let spyBars: Bar[] = [];
  try {
    if (broker.getHistoricalBars) {
      spyBars = await broker.getHistoricalBars(SPY_SYMBOL, {
        timeframe: "1D",
        limit: 252,
        start: barsStartStr,
      });
    }
  } catch (err) {
    errors.push(`SPY bars: ${err}`);
  }

  const barsMap = new Map<string, Bar[]>();
  const symbols = Array.from(allSymbols.keys());
  const BATCH = 5;

  for (let i = 0; i < symbols.length; i += BATCH) {
    const batch = symbols.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map(async (sym) => {
        if (!broker.getHistoricalBars) return { symbol: sym, bars: [] as Bar[] };
        const bars = await broker.getHistoricalBars(sym, {
          timeframe: "1D",
          limit: 252,
          start: barsStartStr,
        });
        return { symbol: sym, bars };
      })
    );

    for (const r of results) {
      if (r.status === "fulfilled") {
        barsMap.set(r.value.symbol, r.value.bars);
      }
    }

    onProgress?.({
      phase: "bars",
      message: `Fetched ${Math.min(i + BATCH, symbols.length)}/${symbols.length} stocks...`,
      progress: Math.min(i + BATCH, symbols.length),
      total: symbols.length,
    });
  }

  // ── Step 3: Pre-filter ────────────────────────────────
  onProgress?.({ phase: "prefilter", message: "Running SEPA template checks..." });

  const preFiltered: PreFilterResult[] = [];
  const failedSymbols: string[] = [];

  for (const sym of symbols) {
    const bars = barsMap.get(sym) ?? [];
    // Existing pipeline names with no usable history must be removed —
    // skipping left junk (pennies / broken pivots) stuck forever.
    if (bars.length < 50) {
      if (existingSymbols.has(sym)) failedSymbols.push(sym);
      continue;
    }

    const result = runPreFilter(sym, bars, spyBars, null);
    if (result.passes) {
      preFiltered.push(result);
    } else if (existingSymbols.has(sym)) {
      // Existing candidate failed — mark for invalidation
      failedSymbols.push(sym);
    }

    onProgress?.({
      phase: "prefilter",
      message: `${sym}: ${result.passes ? "PASS" : "FAIL"} (SEPA ${result.sepa.passCount}/8)`,
      symbol: sym,
    });
  }

  // ── Step 4: Invalidate broken candidates ──────────────
  if (failedSymbols.length > 0) {
    const invalidatedRows = await invalidateBrokenCandidates(
      failedSymbols,
      "SEPA template broken in nightly re-scan"
    );
    invalidated = invalidatedRows.length;
    onProgress?.({
      phase: "invalidate",
      message: `${invalidated} candidates invalidated (SEPA broke)`,
    });
  }

  // ── Step 5: Upsert candidates ─────────────────────────
  onProgress?.({ phase: "upsert", message: `Adding/updating ${preFiltered.length} candidates...` });

  for (const pf of preFiltered) {
    const bars = barsMap.get(pf.symbol) ?? [];
    const volSignal = classifyVolumeSignal(bars);
    const universeStock = allSymbols.get(pf.symbol);
    const pivot = detectActionablePivot(bars);
    const explanation = buildDeterministicExplanation({
      symbol: pf.symbol,
      sepaPassCount: pf.sepa.passCount,
      baseScore: pf.baseScore.totalBaseScore,
      relativeStrength: pf.relativeStrength,
      volumeSignal: volSignal,
      price: pf.price,
      sma50: pf.sma50,
      sma200: pf.sma200,
      pivotPrice: pivot?.pivotPrice,
      distanceToPivotPct: pivot?.distanceToPivotPct,
      disqualificationReasons: pf.disqualification.reasons,
    });

    const candidateInput: CandidateInput = {
      symbol: pf.symbol,
      score: pf.baseScore.totalBaseScore, // Agent will add TV+fund points later
      baseScore: pf.baseScore.totalBaseScore,
      sepaPassCount: pf.sepa.passCount,
      sepaDetails: JSON.stringify(pf.sepa.criteria),
      currentPrice: pf.price,
      pivotPrice: pivot?.pivotPrice,
      distanceToPivotPct: pivot?.distanceToPivotPct,
      volumeSignal: volSignal,
      relativeStrength: pf.relativeStrength,
      explanation,
      sources: universeStock?.sources,
      lastScanId: run.scanId,
    };

    const isNew = !existingSymbols.has(pf.symbol);
    await addCandidate(candidateInput);

    if (isNew) added++;
    else updated++;

    onProgress?.({
      phase: "upsert",
      message: `${pf.symbol}: ${isNew ? "NEW" : "updated"} (score ${pf.baseScore.totalBaseScore})`,
      symbol: pf.symbol,
    });
  }

  // ── Complete scan run ─────────────────────────────────
  await completeScanRun({
    scanId: run.scanId,
    status: preFiltered.length > 0 ? "COMPLETED" : "NO_TRADE",
    noTradeReason: preFiltered.length === 0
      ? `No stocks passed SEPA template from ${allSymbols.size} analyzed`
      : undefined,
    universeSize: allSymbols.size,
    qualifiedCount: preFiltered.length,
    scanDurationMs: Date.now() - start,
  });

  onProgress?.({
    phase: "complete",
    message: `Scan complete: ${added} new, ${updated} updated, ${invalidated} invalidated`,
  });

  return {
    scanId: run.scanId,
    added,
    updated,
    invalidated,
    universeSize: allSymbols.size,
    qualifiedCount: preFiltered.length,
    durationMs: Date.now() - start,
    errors,
  };
}
