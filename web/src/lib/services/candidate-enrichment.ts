/**
 * Discover Phase B — agent enrichment helpers (evaluate-candidate contract).
 *
 * Web owns SEPA/base/pivot; Hermes only returns qualitative enrichment.
 * Deterministic explanation is the hard fallback when agent times out or returns null.
 *
 * Refs: feature-discovery.md Phase B, product-skills/common/evaluate-candidate
 */

import type { PreFilterResult } from "@/lib/services/scoring-engine";

/** Hermes evaluate-candidate can exceed 45s under load; fail closed to deterministic copy. */
export const PER_STOCK_TIMEOUT_MS = 60_000;
/** After this many consecutive agent timeouts in one scan, skip remaining Hermes calls. */
export const AGENT_TIMEOUT_CIRCUIT_BREAKER = 3;

export interface EnrichmentRegimeContext {
  regime: string;
  scanGuidance: string;
}

export interface EnrichmentPivotContext {
  pivotPrice?: number;
  distanceToPivotPct?: number | null;
  volumeSignal?: string;
}

export interface AgentEnrichmentResult {
  tvConsensus?: string;
  companyName?: string;
  setupType: string;
  /** Prefer over setupReasoning when present (evaluate-candidate v2). */
  explanation?: string;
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

export class AgentEnrichmentTimeoutError extends Error {
  constructor(symbol: string, timeoutMs: number) {
    super(`Agent enrichment timed out for ${symbol} after ${timeoutMs}ms`);
    this.name = "AgentEnrichmentTimeoutError";
  }
}

export function isAgentTimeoutError(err: unknown): boolean {
  if (err instanceof AgentEnrichmentTimeoutError) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /abort|timeout|TimeoutError/i.test(msg);
}

/** Prefer agent explanation / setupReasoning when long enough; else deterministic. */
export function resolveCandidateExplanation(
  agent: AgentEnrichmentResult | null | undefined,
  deterministic: string
): string {
  const fromAgent =
    (agent?.explanation && agent.explanation.trim()) ||
    (agent?.setupReasoning && agent.setupReasoning.trim()) ||
    "";
  if (fromAgent.length > 40) return fromAgent;
  return deterministic;
}

export function buildEnrichmentPrompt(
  pf: PreFilterResult,
  regime: EnrichmentRegimeContext,
  pivot?: EnrichmentPivotContext
): string {
  const sepaDetail = pf.sepa.criteria
    .map((c) => `  ${c.passes ? "✅" : "❌"} ${c.label}: ${c.actual} (${c.threshold})`)
    .join("\n");

  const pivotLine =
    pivot?.pivotPrice != null
      ? `  Pivot (deterministic): $${pivot.pivotPrice.toFixed(2)} (${
          pivot.distanceToPivotPct != null
            ? `${pivot.distanceToPivotPct.toFixed(1)}% from price`
            : "distance n/a"
        })`
      : "  Pivot (deterministic): not detected";

  const volumeLine =
    pivot?.volumeSignal != null
      ? `  Volume signal: ${pivot.volumeSignal}`
      : "";

  return `Follow the evaluate-candidate skill. Enrich ONE SEPA-prequalified Discover candidate.

Do NOT re-score SEPA or base score. Treat pre-computed fields as ground truth.

PRE-COMPUTED DATA:
  Symbol: ${pf.symbol}
  Price: $${pf.price.toFixed(2)}
  Base Score: ${pf.baseScore.totalBaseScore}/55
  RSI(14): ${pf.rsi14.toFixed(1)}
  Relative Strength vs SPY: ${pf.relativeStrength}
  Volume Ratio (5d/50d): ${pf.volumeRatio.toFixed(2)}x
  SMA50: $${pf.sma50.toFixed(2)}  SMA200: $${pf.sma200.toFixed(2)}
  SEPA Template: ${pf.sepa.passCount}/8
${sepaDetail}
${pivotLine}
${volumeLine}
  Market Regime: ${regime.regime} — ${regime.scanGuidance}

YOUR TASKS (evaluate-candidate):
1. Call get_tv_analysis for ${pf.symbol} interval 1d
2. Call get_fundamentals for ${pf.symbol}
3. Optionally get_historical_data if TV is not SELL/STRONG_SELL
4. Classify setupType: VCP | PULLBACK | BREAKOUT | RS_LEADER | SEPA | NONE
5. Write required "explanation" paragraph (SEPA/base/RS/volume + what to watch + invalidation)
6. Confirm or refine pivotPrice and distanceToPivot (percent; negative = below pivot)
7. Provide entryZone, stopArea, targetArea, rewardToRisk when setup is usable

Return ONLY this JSON (no markdown fences):
{
  "symbol": "${pf.symbol}",
  "companyName": "...",
  "tvConsensus": "STRONG_BUY|BUY|NEUTRAL|SELL|STRONG_SELL",
  "setupType": "VCP|PULLBACK|BREAKOUT|RS_LEADER|SEPA|NONE",
  "explanation": "One plain-English paragraph referencing pre-computed SEPA/base/RS/volume",
  "setupReasoning": "Optional shorter setup note",
  "entryZone": "$X-$Y",
  "stopArea": "$Z",
  "targetArea": "$W",
  "rewardToRisk": 2.5,
  "sector": "Technology",
  "earningsDays": 45,
  "epsGrowth": 25.0,
  "revenueGrowth": 15.0,
  "riskNote": "Key risk to watch",
  "trendStatus": "One-line trend assessment",
  "pivotPrice": 146.20,
  "distanceToPivot": -2.7
}`;
}

export const EVALUATE_CANDIDATE_SYSTEM_PROMPT = `You are running the Altoguarda Discover Job 1 skill: evaluate-candidate.

The web orchestrator already computed SEPA, base score, RS, volume, and a deterministic pivot.
Your job is QUALITATIVE enrichment only via momentum-mcp tools. Do not re-compute or override SEPA pass/fail or base score math.

RULES:
- Follow the evaluate-candidate skill contract.
- Call get_tv_analysis (1d) and get_fundamentals; optional get_historical_data.
- Required output fields: explanation, pivotPrice, distanceToPivot, setupType, plus entry/stop/target when usable.
- explanation must reference pre-computed SEPA/base/RS/volume and state what to watch / what invalidates.
- If a tool fails, continue with available data. Target ≤45 seconds.
- Return ONLY a JSON object. No markdown fences, no preamble.
- Never authorize or submit orders.`;

export function parseEnrichmentResult(
  text: string,
  symbol: string
): AgentEnrichmentResult | null {
  let jsonMatch = text.match(/\{[\s\S]*"setupType"[\s\S]*\}/);
  if (!jsonMatch) jsonMatch = text.match(/\{[\s\S]*"explanation"[\s\S]*\}/);
  if (!jsonMatch) jsonMatch = text.match(/\{[\s\S]*"tvConsensus"[\s\S]*\}/);
  if (!jsonMatch) jsonMatch = text.match(/\{[\s\S]*"sector"[\s\S]*\}/);
  if (!jsonMatch) {
    console.warn(
      `[scan] [${symbol}] No JSON found in ${text.length} chars of agent response`
    );
    return null;
  }

  try {
    const data = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    const explanation =
      typeof data.explanation === "string" ? data.explanation : undefined;
    const setupReasoning =
      typeof data.setupReasoning === "string" ? data.setupReasoning : undefined;
    const trendDescription =
      typeof data.trendStatus === "string"
        ? data.trendStatus
        : typeof data.trendDescription === "string"
          ? data.trendDescription
          : undefined;

    return {
      tvConsensus:
        typeof data.tvConsensus === "string" ? data.tvConsensus : undefined,
      companyName:
        typeof data.companyName === "string" ? data.companyName : undefined,
      setupType: typeof data.setupType === "string" ? data.setupType : "NONE",
      explanation,
      setupReasoning: setupReasoning ?? explanation,
      entryZone: typeof data.entryZone === "string" ? data.entryZone : undefined,
      stopArea: typeof data.stopArea === "string" ? data.stopArea : undefined,
      targetArea:
        typeof data.targetArea === "string" ? data.targetArea : undefined,
      rewardToRisk:
        typeof data.rewardToRisk === "number" ? data.rewardToRisk : undefined,
      sector: typeof data.sector === "string" ? data.sector : undefined,
      earningsDays:
        typeof data.earningsDays === "number" ? data.earningsDays : undefined,
      epsGrowth: typeof data.epsGrowth === "number" ? data.epsGrowth : undefined,
      revenueGrowth:
        typeof data.revenueGrowth === "number" ? data.revenueGrowth : undefined,
      riskNote: typeof data.riskNote === "string" ? data.riskNote : undefined,
      trendDescription,
      pivotPrice:
        typeof data.pivotPrice === "number" ? data.pivotPrice : undefined,
      distanceToPivot:
        typeof data.distanceToPivot === "number"
          ? data.distanceToPivot
          : undefined,
    };
  } catch (err) {
    console.warn(`[scan] [${symbol}] Failed to parse enrichment JSON:`, err);
    return null;
  }
}
