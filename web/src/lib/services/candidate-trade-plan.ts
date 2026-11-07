/**
 * Discover Phase B3 — trade plan on promote (draft-trade-plan + deterministic fallback).
 * Never submits broker orders.
 */

import type { TradePlan } from "@/lib/services/candidate-service";
import { updateTradePlan, getCandidate } from "@/lib/services/candidate-service";
import { suggestPlanFromLive } from "@/lib/chart/sync";
import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";
import { getBroker } from "@/lib/broker";
import { computePositionSize } from "@/lib/services/risk-engine";

const PLAN_TIMEOUT_MS = 40_000;

function hermesApiUrl() {
  return process.env.HERMES_API_URL ?? "";
}
function hermesApiKey() {
  return process.env.HERMES_API_KEY ?? "";
}
function hermesModel() {
  return process.env.HERMES_MODEL ?? "altoguarda-paper";
}

function parseMoney(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/(\d+(\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

/** Deterministic geometry from pivot / price when agent unavailable. */
export function buildDeterministicTradePlan(params: {
  currentPrice: number;
  pivotPrice?: number | null;
}): TradePlan {
  return suggestPlanFromLive(params);
}

function parseAgentPlan(text: string): TradePlan | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const data = JSON.parse(match[0]) as Record<string, unknown>;
    // draft-trade-plan may nest under trade_plan or flat entry/stop/target
    const plan =
      typeof data.trade_plan === "object" && data.trade_plan
        ? (data.trade_plan as Record<string, unknown>)
        : data;
    const entry =
      (typeof plan.entry === "string" && plan.entry) ||
      (typeof plan.entryZone === "string" && plan.entryZone) ||
      (typeof plan.entry_zone === "string" && plan.entry_zone) ||
      null;
    const stop =
      (typeof plan.stop === "string" && plan.stop) ||
      (typeof plan.stopArea === "string" && plan.stopArea) ||
      (typeof plan.protective_stop === "string" && plan.protective_stop) ||
      null;
    const target =
      (typeof plan.target === "string" && plan.target) ||
      (typeof plan.targetArea === "string" && plan.targetArea) ||
      (typeof plan.profit_target === "string" && plan.profit_target) ||
      null;
    if (!entry || !stop || !target) return null;
    const rr =
      typeof plan.rewardToRisk === "number"
        ? plan.rewardToRisk
        : typeof plan.reward_to_risk === "number"
          ? plan.reward_to_risk
          : undefined;
    return { entry, stop, target, rewardRisk: rr };
  } catch {
    return null;
  }
}

async function draftPlanWithAgent(symbol: string, context: string): Promise<TradePlan | null> {
  if (!hermesApiUrl() || !hermesApiKey()) return null;

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), PLAN_TIMEOUT_MS);
  try {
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
            content: HERMES_PROMPTS.tradePlan.system,
          },
          {
            role: "user",
            content: `Draft a swing trade plan for ${symbol}.\n\n${context}`,
          },
        ],
        stream: false,
      }),
      signal: ac.signal,
    });
    if (!resp.ok) return null;
    const body = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content ?? "";
    return parseAgentPlan(text);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/**
 * Ensure candidate has a trade plan after promote to ON_DECK.
 * Prefers agent draft-trade-plan; falls back to deterministic geometry.
 */
export async function ensureTradePlanOnPromote(candidateId: number): Promise<{
  plan: TradePlan;
  source: "agent" | "deterministic" | "existing";
}> {
  const current = await getCandidate(candidateId);
  if (!current) throw new Error("Candidate not found");

  if (current.planEntry && current.planStop && current.planTarget) {
    return {
      plan: {
        entry: current.planEntry,
        stop: current.planStop,
        target: current.planTarget,
        rewardRisk: current.planRewardRisk
          ? parseFloat(current.planRewardRisk)
          : undefined,
        shares: current.planShares ?? undefined,
      },
      source: "existing",
    };
  }

  const price = current.currentPrice ? parseFloat(current.currentPrice) : NaN;
  const pivot = current.pivotPrice ? parseFloat(current.pivotPrice) : null;
  const context = [
    `Symbol: ${current.symbol}`,
    `Price: ${current.currentPrice}`,
    `Pivot: ${current.pivotPrice}`,
    `Distance to pivot %: ${current.distanceToPivotPct}`,
    `SEPA: ${current.sepaPassCount}/8`,
    `Base score: ${current.baseScore}`,
    `Setup: ${current.setupType}`,
    `Explanation: ${current.explanation ?? ""}`,
  ].join("\n");

  let plan = await draftPlanWithAgent(current.symbol, context);
  let source: "agent" | "deterministic" = "agent";
  if (!plan) {
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error("Cannot draft plan without current price");
    }
    plan = buildDeterministicTradePlan({ currentPrice: price, pivotPrice: pivot });
    source = "deterministic";
  }

  // Fill R:R if missing
  if (plan.rewardRisk == null) {
    const e = parseMoney(plan.entry);
    const s = parseMoney(plan.stop);
    const t = parseMoney(plan.target);
    if (e && s && t && e !== s) {
      plan.rewardRisk = Math.round(((t - e) / Math.abs(e - s)) * 100) / 100;
    }
  }

  // Compute position size from account equity
  if (plan.shares == null) {
    const entryNum = parseMoney(plan.entry);
    const stopNum = parseMoney(plan.stop);
    if (entryNum && stopNum && entryNum > 0 && stopNum > 0) {
      try {
        const balances = await getBroker().getBalances();
        const sizing = computePositionSize({
          equity: balances.equity,
          entryPrice: entryNum,
          stopPrice: stopNum,
        });
        plan.shares = sizing.quantity;
        plan.riskAmount = sizing.riskAmount;
        plan.riskPct = sizing.riskPct;
      } catch {
        console.warn("[trade-plan] Could not fetch equity for sizing — leaving shares blank");
      }
    }
  }

  await updateTradePlan(candidateId, plan);
  return { plan, source };
}

export { parseMoney };
