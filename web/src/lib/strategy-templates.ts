import type { SetupType, MarketRegime } from "@/types/trading";
import type { RiskConfig } from "@/lib/services/risk-engine";

export interface StrategyTemplate {
  id: string;
  name: string;
  tagline: string;
  description: string;
  preferredSetups: SetupType[];
  scanApproach: string;
  riskPreset: Partial<RiskConfig>;
  suggestedSymbols: string[];
  icon: "Zap" | "TrendingUp" | "Shield";
  regimeGuidance: Record<MarketRegime, string>;
}

export const STRATEGY_TEMPLATES: readonly StrategyTemplate[] = [
  {
    id: "MOMENTUM_BREAKOUT",
    name: "Momentum Breakout",
    tagline: "Catch stocks breaking out of bases with strong momentum",
    description:
      "Targets SEPA-qualified stocks breaking out of volatility contraction patterns and consolidation bases. Best suited for trending markets with strong breadth.",
    preferredSetups: ["VCP", "BREAKOUT"],
    scanApproach:
      "Use the SEPA momentum scan preset. Look for stocks passing the trend template with tightening price ranges and volume dry-ups preceding breakout attempts.",
    riskPreset: {
      maxPositions: 6,
      riskPctRiskOn: 0.75,
      riskPctCautious: 0.25,
      minRewardToRisk: 2.0,
    },
    suggestedSymbols: [
      "NVDA", "AAPL", "MSFT", "META", "GOOGL", "AMZN", "AVGO", "CRM",
    ],
    icon: "Zap",
    regimeGuidance: {
      RISK_ON:
        "Aggressive entries allowed. Full position sizes on VCP and breakout setups. Favor high-RS stocks in leading sectors.",
      MODERATE:
        "Standard position sizing. Focus on the highest-quality VCP patterns with clear volume confirmation.",
      CAUTIOUS:
        "Reduce position sizes. Only take breakouts with exceptional volume and tight risk. Prefer RS leaders.",
      OFF:
        "Avoid new breakout entries. Market conditions unfavorable for momentum strategies. Monitor only.",
    },
  },
  {
    id: "TREND_PULLBACK",
    name: "Trend Pullback",
    tagline: "Buy dips in established uptrends near key moving averages",
    description:
      "Enters on pullbacks to the 21-day or 50-day moving average in stocks with established uptrends. Lower trade frequency, wider stops, works across most regimes.",
    preferredSetups: ["PULLBACK"],
    scanApproach:
      "Scan for stocks pulling back to the 21 EMA or 50 SMA while maintaining an uptrend structure. Look for decreasing volume on the pullback and support at prior pivot levels.",
    riskPreset: {
      maxPositions: 5,
      riskPctRiskOn: 0.75,
      riskPctCautious: 0.35,
      minRewardToRisk: 2.5,
    },
    suggestedSymbols: [
      "AAPL", "MSFT", "GOOGL", "UNH", "V", "MA", "COST", "LLY",
    ],
    icon: "TrendingUp",
    regimeGuidance: {
      RISK_ON:
        "Full pullback entries allowed. Can take slightly deeper pullbacks (to 50 SMA). Target wider moves.",
      MODERATE:
        "Standard pullback entries near 21 EMA. Require clear bounce confirmation before entry.",
      CAUTIOUS:
        "Only take pullbacks in the strongest RS leaders. Tighten stops and reduce position sizes by 50%.",
      OFF:
        "No new pullback entries. Existing positions should tighten trailing stops. Wait for regime improvement.",
    },
  },
  {
    id: "CONSERVATIVE_RS",
    name: "RS Leaders",
    tagline: "Own the strongest stocks with tight risk and patience",
    description:
      "Focuses exclusively on relative-strength leaders — stocks outperforming 85%+ of the market. Conservative sizing with tight risk controls for capital preservation.",
    preferredSetups: ["BREAKOUT", "PULLBACK"],
    scanApproach:
      "Screen for stocks with RS rating above 85. Filter for institutional accumulation and sector leadership. Prefer stocks near 52-week highs with constructive bases.",
    riskPreset: {
      maxPositions: 4,
      riskPctRiskOn: 0.5,
      riskPctCautious: 0.2,
      minRewardToRisk: 3.0,
      maxSinglePositionPct: 15,
    },
    suggestedSymbols: [
      "LLY", "AVGO", "COST", "GE", "META", "UBER", "NOW", "PANW",
    ],
    icon: "Shield",
    regimeGuidance: {
      RISK_ON:
        "Full entries in RS leaders with confirmed accumulation. Can hold up to max positions.",
      MODERATE:
        "Standard entries but only in top-decile RS stocks. Require at least 3:1 reward-to-risk.",
      CAUTIOUS:
        "Only enter the absolute strongest names. Reduce position count to 2-3 max. Tight stops.",
      OFF:
        "No new entries. Protect capital. Only hold existing positions with trailing stops at breakeven or better.",
    },
  },
] as const;

export const CUSTOM_TEMPLATE: StrategyTemplate = {
  id: "CUSTOM",
  name: "Custom",
  tagline: "Bring your own stocks and ETFs",
  description:
    "Trade your own selection of stocks and ETFs with sensible default risk parameters. No preset scan bias — all setup types are considered equally.",
  preferredSetups: ["VCP", "BREAKOUT", "PULLBACK"],
  scanApproach:
    "Broad scan across all setup types. No preset bias — evaluate each candidate on its own merits.",
  riskPreset: {
    maxPositions: 5,
    riskPctRiskOn: 0.5,
    riskPctCautious: 0.25,
    minRewardToRisk: 2.0,
  },
  suggestedSymbols: [],
  icon: "TrendingUp",
  regimeGuidance: {
    RISK_ON: "Standard entries allowed across all setup types.",
    MODERATE: "Standard entries with confirmation. Favor higher-quality setups.",
    CAUTIOUS: "Reduce position sizes. Only take setups with clear risk/reward.",
    OFF: "Avoid new entries. Protect capital. Monitor only.",
  },
};

export function getTemplateById(id: string): StrategyTemplate {
  if (id === "CUSTOM") return CUSTOM_TEMPLATE;
  const found = STRATEGY_TEMPLATES.find((t) => t.id === id);
  return found ?? STRATEGY_TEMPLATES[0];
}

export function isCustomStrategy(id: string): boolean {
  return !STRATEGY_TEMPLATES.some((t) => t.id === id);
}

export function setupMatchesStrategy(setupType: string, strategyId: string): boolean {
  const template = getTemplateById(strategyId);
  return (template.preferredSetups as readonly string[]).includes(setupType);
}

export function getStrategySepaRelaxations(strategyId: string): {
  relaxCriteria: number[];
  sepaPassOverride: number;
} {
  switch (strategyId) {
    case "TREND_PULLBACK":
      // Criterion 6 ("Price > 50 SMA") is antithetical to pullback-at-50-SMA
      return { relaxCriteria: [6], sepaPassOverride: 4 };
    case "CONSERVATIVE_RS":
      return { relaxCriteria: [], sepaPassOverride: 6 };
    default:
      return { relaxCriteria: [], sepaPassOverride: 5 };
  }
}
