import type { SetupType, MarketRegime, AutomationLevel } from "@/types/trading";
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
  icon: "Zap" | "TrendingUp" | "Shield" | "Wrench" | "Percent";
  regimeGuidance: Record<MarketRegime, string>;
  templateLabel: string;
  primaryMetric: "pivotDistance" | "maDistance" | "rsRank";
  primaryMetricLabel: string;
  automationLevel: AutomationLevel;
  supportedLevels: AutomationLevel[];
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
    templateLabel: "Trend Template",
    primaryMetric: "pivotDistance",
    primaryMetricLabel: "to pivot",
    automationLevel: "assisted",
    supportedLevels: ["manual", "assisted"],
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
    templateLabel: "Pullback Template",
    primaryMetric: "maDistance",
    primaryMetricLabel: "to 21 EMA",
    automationLevel: "assisted",
    supportedLevels: ["manual", "assisted"],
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
    templateLabel: "RS Leaders Template",
    primaryMetric: "rsRank",
    primaryMetricLabel: "RS rank",
    automationLevel: "assisted",
    supportedLevels: ["manual", "assisted"],
  },
  {
    id: "DAILY_1PCT",
    name: "Daily 1% Scalper",
    tagline: "Find consistent 1% daily gainers, scalp the best",
    description:
      "Screens for stocks that delivered at least 1% daily profit consistently over the last 6 months. Buys the top performers and sells when 1% profit is available on any market day. Fully mechanical — the agent handles screening and execution.",
    preferredSetups: ["BREAKOUT", "PULLBACK"],
    scanApproach:
      "Screen for liquid US stocks with average daily range >= 1%, strong uptrend above 50/200 SMA, and high relative strength. Use get_historical_data to verify ADR consistency over 6 months. Buy near support, sell at 1% profit target.",
    riskPreset: {
      maxPositions: 8,
      riskPctRiskOn: 0.5,
      riskPctCautious: 0.25,
      minRewardToRisk: 1.0,
    },
    suggestedSymbols: [],
    icon: "Percent",
    regimeGuidance: {
      RISK_ON:
        "Full entries allowed. Up to 8 positions. Agent screens for the best daily performers.",
      MODERATE:
        "Standard entries. Reduce to 5-6 positions. Focus on the most consistent gainers.",
      CAUTIOUS:
        "Reduce to 3-4 positions. Only the most liquid, consistent performers. Tighten stops.",
      OFF:
        "No new entries. Daily scalping is high-risk in adverse regimes. Wait for improvement.",
    },
    templateLabel: "Daily 1% Template",
    primaryMetric: "pivotDistance",
    primaryMetricLabel: "to entry",
    automationLevel: "mechanical",
    supportedLevels: ["mechanical"],
  },
] as const;

export const CUSTOM_TEMPLATE: StrategyTemplate = {
  id: "CUSTOM",
  name: "Custom",
  tagline: "Bring your own strategy — manual, assisted, or fully mechanical",
  description:
    "Define your own trading rules and let the agent find matching stocks. Supports all automation levels including mechanical execution with custom entry/exit criteria.",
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
  icon: "Wrench",
  regimeGuidance: {
    RISK_ON: "Standard entries allowed across all setup types.",
    MODERATE: "Standard entries with confirmation. Favor higher-quality setups.",
    CAUTIOUS: "Reduce position sizes. Only take setups with clear risk/reward.",
    OFF: "Avoid new entries. Protect capital. Monitor only.",
  },
  templateLabel: "Trend Template",
  primaryMetric: "pivotDistance",
  primaryMetricLabel: "to pivot",
  automationLevel: "assisted",
  supportedLevels: ["manual", "assisted", "mechanical"],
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

export function isMechanical(level: AutomationLevel): boolean {
  return level === "mechanical" || level === "autonomous";
}

export function requiresPipelineStages(level: AutomationLevel): boolean {
  return level === "manual" || level === "assisted";
}

export function requiresAnalysis(level: AutomationLevel): boolean {
  return level === "manual";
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
    case "DAILY_1PCT":
      return { relaxCriteria: [1, 2, 3, 4, 5, 6], sepaPassOverride: 0 };
    default:
      return { relaxCriteria: [], sepaPassOverride: 5 };
  }
}
