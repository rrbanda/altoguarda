/**
 * POST /api/proposals/draft
 *
 * Compute position size via risk engine and create a risk-gated proposal.
 * Accepts entry/stop/target (no quantity) — sizing is automatic.
 * Returns the full proposal with risk gate decision.
 *
 * Used by dashboard-mcp so Hermes can draft proposals without needing
 * broker credentials. The approval step is a separate human action.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { createProposal } from "@/lib/services/proposal-service";
import {
  computePositionSize,
  type RiskConfig,
} from "@/lib/services/risk-engine";
import { getLatestConfig } from "@/lib/services/config-reader";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { getTradingPlan } from "@/lib/services/trading-plan-service";

export async function POST(req: NextRequest) {
  const { error } = await requireAuth();
  if (error) return error;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }

  const symbol = body.symbol as string | undefined;
  const side = body.side as string | undefined;
  const setupType = body.setupType as string | undefined;
  const entryPrice = Number(body.entryPrice);
  const stopPrice = Number(body.stopPrice);
  const targetPrice = Number(body.targetPrice);
  const rationale = body.rationale as string | undefined;
  const catalyst = body.catalyst as string | undefined;

  if (!symbol || !side || !setupType) {
    return NextResponse.json(
      { error: "Missing required fields: symbol, side, setupType" },
      { status: 400 },
    );
  }

  if (!["BUY", "SELL"].includes(side)) {
    return NextResponse.json(
      { error: "side must be BUY or SELL" },
      { status: 400 },
    );
  }

  if (isNaN(entryPrice) || isNaN(stopPrice) || isNaN(targetPrice)) {
    return NextResponse.json(
      { error: "entryPrice, stopPrice, and targetPrice must be numbers" },
      { status: 400 },
    );
  }

  if (entryPrice <= 0 || stopPrice <= 0 || targetPrice <= 0) {
    return NextResponse.json(
      { error: "All prices must be positive" },
      { status: 400 },
    );
  }

  if (side === "BUY" && stopPrice >= entryPrice) {
    return NextResponse.json(
      { error: "Stop price must be below entry price for BUY" },
      { status: 400 },
    );
  }

  if (side === "BUY" && targetPrice <= entryPrice) {
    return NextResponse.json(
      { error: "Target price must be above entry price for BUY" },
      { status: 400 },
    );
  }

  try {
    const { getBroker } = await import("@/lib/broker");
    const broker = getBroker();
    const [balances, regimeData, configData, planData] = await Promise.all([
      broker.getBalances(),
      getCurrentRegime(),
      getLatestConfig(),
      getTradingPlan(),
    ]);

    const config: RiskConfig = {
      ...configData.config,
      ...(planData.riskOverrides as Partial<RiskConfig>),
    };

    const sizing = computePositionSize({
      equity: balances.equity,
      entryPrice,
      stopPrice,
      regime: regimeData.regime,
      config,
    });

    const result = await createProposal({
      symbol: symbol.toUpperCase(),
      side: side as "BUY" | "SELL",
      setupType,
      entryPrice,
      stopPrice,
      targetPrice,
      quantity: sizing.quantity,
      rationale,
      catalyst,
    });

    const rewardToRisk =
      entryPrice !== stopPrice
        ? Math.abs(targetPrice - entryPrice) /
          Math.abs(entryPrice - stopPrice)
        : 0;

    const round2 = (n: number) => Math.round(n * 100) / 100;

    return NextResponse.json(
      {
        proposalId: result.proposalId,
        symbol: symbol.toUpperCase(),
        side,
        setupType,
        entryPrice,
        stopPrice,
        targetPrice,
        quantity: sizing.quantity,
        riskAmount: round2(sizing.riskAmount),
        riskPct: round2(sizing.riskPct * 100),
        rewardToRisk: round2(rewardToRisk),
        riskGateDecision: result.riskGateDecision,
        reasons: result.reasons,
        regime: regimeData.regime,
        equity: round2(balances.equity),
      },
      { status: result.riskGateDecision === "ALLOW" ? 201 : 200 },
    );
  } catch (err) {
    console.error("[proposals/draft] Error:", err);
    return NextResponse.json(
      {
        error: `Failed to draft proposal: ${err instanceof Error ? err.message : "unknown error"}`,
      },
      { status: 500 },
    );
  }
}
