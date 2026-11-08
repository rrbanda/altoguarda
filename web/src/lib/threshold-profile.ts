import type { TraderProfile, ExperienceLevel, RiskAppetite } from "./trader-profile";
import { DEFAULT_TRADER_PROFILE, profileLabel } from "./trader-profile";

export interface ThresholdProfile {
  // Disqualification filters
  minSwingPrice: number;
  minAvgVolume50: number;
  earningsBlackoutDays: number;

  // Quality gates
  sepaPassThreshold: number;
  actionableScoreGate: number;
  settingUpScoreGate: number;
  earlyStageScoreGate: number;

  // Regime-adaptive base scores (RISK_ON / MODERATE / CAUTIOUS / OFF)
  regimeMinBaseScores: Record<string, number>;

  // Discover pipeline
  rsCliff: number;
  maxAutoProposals: number;
  autoPromotePivotPct: number;
  maxNewCandidates: Record<string, number>;

  // Risk parameters (profile-resolved defaults, before riskOverrides)
  maxHeatNormal: number;
  maxHeatCautious: number;
  dailyLossLimitPct: number;
  maxDrawdownPct: number;
  riskPctRiskOn: number;
  riskPctCautious: number;
  minRewardToRisk: number;
  maxPositions: number;

  // Metadata
  profileLabel: string;
  warnings: string[];
}

const EXPERIENCE_THRESHOLDS: Record<ExperienceLevel, {
  minSwingPrice: number;
  sepaPassThreshold: number;
  earningsBlackoutDays: number;
  actionableScoreGate: number;
  settingUpScoreGate: number;
  earlyStageScoreGate: number;
  rsCliff: number;
  autoPromotePivotPct: number;
  maxAutoProposals: number;
  baseScoreOffset: number;
}> = {
  BEGINNER: {
    minSwingPrice: 12,
    sepaPassThreshold: 6,
    earningsBlackoutDays: 10,
    actionableScoreGate: 80,
    settingUpScoreGate: 65,
    earlyStageScoreGate: 55,
    rsCliff: 40,
    autoPromotePivotPct: 5,
    maxAutoProposals: 1,
    baseScoreOffset: 5,
  },
  INTERMEDIATE: {
    minSwingPrice: 8,
    sepaPassThreshold: 5,
    earningsBlackoutDays: 5,
    actionableScoreGate: 75,
    settingUpScoreGate: 60,
    earlyStageScoreGate: 50,
    rsCliff: 35,
    autoPromotePivotPct: 8,
    maxAutoProposals: 2,
    baseScoreOffset: 0,
  },
  ADVANCED: {
    minSwingPrice: 5,
    sepaPassThreshold: 5,
    earningsBlackoutDays: 3,
    actionableScoreGate: 70,
    settingUpScoreGate: 55,
    earlyStageScoreGate: 45,
    rsCliff: 30,
    autoPromotePivotPct: 10,
    maxAutoProposals: 3,
    baseScoreOffset: -3,
  },
};

const RISK_THRESHOLDS: Record<RiskAppetite, {
  maxHeatNormal: number;
  maxHeatCautious: number;
  dailyLossLimitPct: number;
  maxDrawdownPct: number;
  riskPctRiskOn: number;
  riskPctCautious: number;
  minRewardToRisk: number;
}> = {
  CONSERVATIVE: {
    maxHeatNormal: 0.02,
    maxHeatCautious: 0.008,
    dailyLossLimitPct: 0.015,
    maxDrawdownPct: 0.08,
    riskPctRiskOn: 0.005,
    riskPctCautious: 0.002,
    minRewardToRisk: 3.0,
  },
  MODERATE: {
    maxHeatNormal: 0.03,
    maxHeatCautious: 0.01,
    dailyLossLimitPct: 0.02,
    maxDrawdownPct: 0.10,
    riskPctRiskOn: 0.0075,
    riskPctCautious: 0.0025,
    minRewardToRisk: 2.0,
  },
  AGGRESSIVE: {
    maxHeatNormal: 0.04,
    maxHeatCautious: 0.015,
    dailyLossLimitPct: 0.03,
    maxDrawdownPct: 0.15,
    riskPctRiskOn: 0.01,
    riskPctCautious: 0.004,
    minRewardToRisk: 1.5,
  },
};

const REGIME_BASE_SCORES: Record<string, number> = {
  RISK_ON: 20,
  MODERATE: 25,
  CAUTIOUS: 35,
  OFF: 45,
};

const REGIME_MAX_CANDIDATES: Record<string, number> = {
  RISK_ON: 15,
  MODERATE: 10,
  CAUTIOUS: 5,
  OFF: 3,
};

interface CapitalAdjustment {
  maxPositions: number;
  minSwingPriceFloor: number;
  minAvgVolume50: number;
}

function capitalAdjustments(capital: number): CapitalAdjustment {
  if (capital < 15_000) {
    return { maxPositions: 3, minSwingPriceFloor: 15, minAvgVolume50: 200_000 };
  }
  if (capital < 50_000) {
    return { maxPositions: 4, minSwingPriceFloor: 0, minAvgVolume50: 200_000 };
  }
  if (capital > 200_000) {
    return { maxPositions: 8, minSwingPriceFloor: 0, minAvgVolume50: 500_000 };
  }
  return { maxPositions: 6, minSwingPriceFloor: 0, minAvgVolume50: 200_000 };
}

export function resolveThresholdProfile(
  profile?: TraderProfile | null,
): ThresholdProfile {
  const p = profile ?? DEFAULT_TRADER_PROFILE;
  const exp = EXPERIENCE_THRESHOLDS[p.experienceLevel];
  const risk = RISK_THRESHOLDS[p.riskAppetite];
  const cap = capitalAdjustments(p.capitalAmount);

  const warnings: string[] = [];

  if (p.capitalAmount < 25_000) {
    warnings.push(
      "PDT rule: with under $25K equity, you're limited to 3 day trades per 5-day rolling window. Swing trades held overnight are not affected."
    );
  }

  if (p.capitalAmount < 5_000) {
    warnings.push(
      `Account size ${formatK(p.capitalAmount)} is very small for swing trading. Consider paper trading until you can fund at least $10K.`
    );
  }

  const maxPositions = Math.min(cap.maxPositions, p.capitalAmount < 15_000 ? 3 : 8);
  const positionSize = p.capitalAmount / maxPositions;
  if (positionSize < 2_000 && p.capitalAmount >= 5_000) {
    warnings.push(
      `${formatK(p.capitalAmount)} capital with ${maxPositions} positions = ~${formatK(positionSize)} per position — commissions will eat into returns.`
    );
  }

  if (p.annualReturnTarget != null && p.annualReturnTarget > 0.5) {
    warnings.push(
      `${Math.round(p.annualReturnTarget * 100)}% annual return target is extremely ambitious. Even top traders average 20-30% over time. Consider lowering expectations to avoid overtrading.`
    );
  }

  const minSwingPrice = Math.max(exp.minSwingPrice, cap.minSwingPriceFloor);
  const minAvgVolume50 = cap.minAvgVolume50;

  const regimeMinBaseScores: Record<string, number> = {};
  for (const [regime, base] of Object.entries(REGIME_BASE_SCORES)) {
    regimeMinBaseScores[regime] = Math.max(0, base + exp.baseScoreOffset);
  }

  return {
    minSwingPrice,
    minAvgVolume50,
    earningsBlackoutDays: exp.earningsBlackoutDays,
    sepaPassThreshold: exp.sepaPassThreshold,
    actionableScoreGate: exp.actionableScoreGate,
    settingUpScoreGate: exp.settingUpScoreGate,
    earlyStageScoreGate: exp.earlyStageScoreGate,
    regimeMinBaseScores,
    rsCliff: exp.rsCliff,
    maxAutoProposals: exp.maxAutoProposals,
    autoPromotePivotPct: exp.autoPromotePivotPct,
    maxNewCandidates: REGIME_MAX_CANDIDATES,
    maxHeatNormal: risk.maxHeatNormal,
    maxHeatCautious: risk.maxHeatCautious,
    dailyLossLimitPct: risk.dailyLossLimitPct,
    maxDrawdownPct: risk.maxDrawdownPct,
    riskPctRiskOn: risk.riskPctRiskOn,
    riskPctCautious: risk.riskPctCautious,
    minRewardToRisk: risk.minRewardToRisk,
    maxPositions,
    profileLabel: profileLabel(p),
    warnings,
  };
}

function formatK(n: number): string {
  if (n >= 1000) return `$${(n / 1000).toFixed(0)}K`;
  return `$${n.toLocaleString()}`;
}
