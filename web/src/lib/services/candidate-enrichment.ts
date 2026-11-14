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

import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";

export interface EnrichmentStrategyContext {
  name: string;
  preferredSetups: string[];
}

export interface EnrichmentTraderContext {
  experienceLevel: string;
  capitalAmount: number;
  riskAppetite: string;
}

export function buildEnrichmentPrompt(
  pf: PreFilterResult,
  regime: EnrichmentRegimeContext,
  pivot?: EnrichmentPivotContext,
  strategy?: EnrichmentStrategyContext,
  trader?: EnrichmentTraderContext,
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

  return `Evaluate ${pf.symbol} as a swing-trade candidate.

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
  Market Regime: ${regime.regime} — ${regime.scanGuidance}${strategy ? `\n  User Strategy: ${strategy.name} (prefers ${strategy.preferredSetups.join(", ")} setups)` : ""}${trader ? `\n  Trader: ${trader.experienceLevel}, $${trader.capitalAmount.toLocaleString()} capital, ${trader.riskAppetite} risk` : ""}

Return ONLY a JSON object in this exact format:
${HERMES_PROMPTS.enrichment.jsonFormat(pf.symbol)}`;
}

export const EVALUATE_CANDIDATE_SYSTEM_PROMPT = HERMES_PROMPTS.enrichment.system;

export function buildByosEnrichmentPrompt(
  pf: PreFilterResult,
  regime: EnrichmentRegimeContext,
  byosRules: import("@/types/trading").ByosRule[],
  pivot?: EnrichmentPivotContext,
): string {
  const rulesSummary = byosRules
    .map((r) => `• ${r.description} (entry: ${r.entryCondition}, exit: ${r.exitCondition})`)
    .join("\n");

  return `Evaluate ${pf.symbol} as a candidate for a custom (BYOS) strategy.

BYOS RULES:
${rulesSummary}

PRE-COMPUTED DATA:
  Symbol: ${pf.symbol}
  Price: $${pf.price.toFixed(2)}
  Base Score: ${pf.baseScore.totalBaseScore}/55
  RSI(14): ${pf.rsi14.toFixed(1)}
  Relative Strength vs SPY: ${pf.relativeStrength}
  Volume Ratio (5d/50d): ${pf.volumeRatio.toFixed(2)}x
  SMA50: $${pf.sma50.toFixed(2)}  SMA200: $${pf.sma200.toFixed(2)}
  Market Regime: ${regime.regime} — ${regime.scanGuidance}${
    pivot?.pivotPrice != null
      ? `\n  Pivot: $${pivot.pivotPrice.toFixed(2)} (${pivot.distanceToPivotPct != null ? `${pivot.distanceToPivotPct.toFixed(1)}% away` : "n/a"})`
      : ""
  }

Return ONLY a JSON object in this exact format:
${HERMES_PROMPTS.enrichment.jsonFormat(pf.symbol)}`;
}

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
