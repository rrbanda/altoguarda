import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api/auth-guard";
import { getResolvedConfig } from "@/lib/services/trading-plan-service";
import { isProfileComplete, formatCapital } from "@/lib/trader-profile";

export async function GET() {
  const { error } = await requireAuth();
  if (error) return error;

  const { plan, thresholds } = await getResolvedConfig();

  const hasProfile = isProfileComplete(plan.traderProfile);

  return NextResponse.json({
    hasProfile,
    profile: hasProfile
      ? {
          experienceLevel: plan.traderProfile.experienceLevel,
          capitalAmount: plan.traderProfile.capitalAmount,
          capitalFormatted: formatCapital(plan.traderProfile.capitalAmount),
          riskAppetite: plan.traderProfile.riskAppetite,
          tradingGoal: plan.traderProfile.tradingGoal,
        }
      : null,
    thresholds: {
      profileLabel: thresholds.profileLabel,
      minSwingPrice: thresholds.minSwingPrice,
      minAvgVolume50: thresholds.minAvgVolume50,
      earningsBlackoutDays: thresholds.earningsBlackoutDays,
      sepaPassThreshold: thresholds.sepaPassThreshold,
      actionableScoreGate: thresholds.actionableScoreGate,
      rsCliff: thresholds.rsCliff,
      maxAutoProposals: thresholds.maxAutoProposals,
      maxPositions: thresholds.maxPositions,
      maxHeatNormal: thresholds.maxHeatNormal,
      maxHeatCautious: thresholds.maxHeatCautious,
      riskPctRiskOn: thresholds.riskPctRiskOn,
      riskPctCautious: thresholds.riskPctCautious,
      minRewardToRisk: thresholds.minRewardToRisk,
      maxDrawdownPct: thresholds.maxDrawdownPct,
      dailyLossLimitPct: thresholds.dailyLossLimitPct,
    },
    warnings: thresholds.warnings,
  });
}
