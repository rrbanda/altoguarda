import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getCurrentRegime } from "@/lib/services/regime-classifier";
import { regimeThresholds, strategyAwareThresholds } from "@/lib/services/scoring-engine";
import { getTradingPlan } from "@/lib/services/trading-plan-service";
import { getTemplateById } from "@/lib/strategy-templates";
import type { MarketRegime } from "@/types/trading";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const [regimeData, plan] = await Promise.all([
      getCurrentRegime(),
      getTradingPlan().catch(() => null),
    ]);
    const thresholds = plan?.strategy
      ? strategyAwareThresholds(regimeData.regime, plan.strategy)
      : regimeThresholds(regimeData.regime);

    const template = plan?.strategy ? getTemplateById(plan.strategy) : null;

    return NextResponse.json({
      regime: regimeData.regime,
      spyChange: regimeData.spyChange ?? null,
      vixLevel: regimeData.vixLevel ?? null,
      strategy: plan?.strategy ?? null,
      strategyName: template?.name ?? null,
      strategyIcon: template?.icon ?? null,
      strategyTagline: template?.tagline ?? null,
      templateLabel: template?.templateLabel ?? "Trend Template",
      regimeGuidance:
        template?.regimeGuidance[regimeData.regime as MarketRegime] ?? null,
      automationLevel: plan?.automationLevel ?? "assisted",
      byosActive: (plan?.byosConfig?.rules?.length ?? 0) > 0,
      byosLastScreened: plan?.byosConfig?.lastScreenedAt ?? null,
      ...thresholds,
    });
  } catch {
    const fallback = regimeThresholds("MODERATE");
    return NextResponse.json({
      regime: "MODERATE",
      spyChange: null,
      vixLevel: null,
      strategy: null,
      strategyName: null,
      strategyIcon: null,
      strategyTagline: null,
      templateLabel: "Trend Template",
      regimeGuidance: null,
      automationLevel: "assisted",
      byosActive: false,
      byosLastScreened: null,
      ...fallback,
    });
  }
}
