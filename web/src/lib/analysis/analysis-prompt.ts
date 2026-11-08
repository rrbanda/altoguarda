/**
 * Analysis task sent to Hermes (AR-F03 / AR-F05).
 *
 * Hermes loads a skill only when the agent calls skill_view, unless a cron
 * job preloads one. This prompt makes that load the first action and passes
 * the web app's context packet so the skill does not curl the API.
 */

import { HERMES_PROMPTS } from "@/lib/hermes-prompts.config";

export interface AnalysisPositionFact {
  symbol: string;
  quantity: number;
  avgEntryPrice: number | string | null;
  currentStop: number | string | null;
  targetPrice: number | string | null;
}

export interface AnalysisStrategyContext {
  name: string;
  preferredSetups: string[];
  riskPreset: Record<string, number>;
  regimeGuidance?: string;
}

export interface AnalysisTraderContext {
  experienceLevel: string;
  capitalAmount: number;
  riskAppetite: string;
  tradingGoal: string;
}

export interface AnalysisPromptInput {
  symbol: string;
  hasExistingPosition: boolean;
  setupType?: string;
  entryPrice?: number;
  stopPrice?: number;
  targetPrice?: number;
  pastLessons?: string;
  portfolioContext: string;
  regimeContext: string;
  strategyContext?: AnalysisStrategyContext;
  traderProfile?: AnalysisTraderContext;
}

export function isAnalysisSkillLoad(toolName: string, preview: string): boolean {
  const blob = `${toolName} ${preview}`.toLowerCase();
  const isSkillTool = /skill[_-]?view/.test(blob);
  return isSkillTool && blob.includes("multi-perspective-analysis");
}

function level(label: string, value: number | undefined): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return `${label}: $${value}`;
}

export function buildAnalysisUserPrompt(input: AnalysisPromptInput): string {
  const lines = [
    `Run multi-perspective-analysis on ${input.symbol}.`,
    "Your first tool call is skill_view for multi-perspective-analysis. Follow that skill. Do not curl. Do not POST /api/proposals.",
    "",
    "## Position category",
    input.hasExistingPosition
      ? HERMES_PROMPTS.analysis.positionExisting
      : HERMES_PROMPTS.analysis.positionNew,
    "",
    "## Discover hints",
  ];

  const hints = [
    input.setupType ? `Setup type: ${input.setupType}` : null,
    level("Suggested entry", input.entryPrice),
    level("Suggested stop", input.stopPrice),
    level("Suggested target", input.targetPrice),
  ].filter((line): line is string => !!line);

  if (hints.length === 0) {
    lines.push(
      "No Discover levels were provided. State entry, stop, and target only when a tool quote or bar supports the number. Otherwise leave those fields null.",
    );
  } else {
    lines.push(...hints);
    lines.push(
      "These hints are not an order. Use them when the chart agrees. Drop any hint you cannot support from a tool result.",
    );
  }

  lines.push("", "## Portfolio context", input.portfolioContext.trim());
  lines.push("", "## Server regime snapshot", input.regimeContext.trim());

  if (input.strategyContext) {
    const sc = input.strategyContext;
    const riskLines = [
      sc.riskPreset.maxPositions != null ? `max ${sc.riskPreset.maxPositions} positions` : null,
      sc.riskPreset.riskPctRiskOn != null ? `${sc.riskPreset.riskPctRiskOn}% risk per trade (risk-on)` : null,
      sc.riskPreset.minRewardToRisk != null ? `min ${sc.riskPreset.minRewardToRisk}:1 R:R` : null,
    ].filter(Boolean).join(", ");
    lines.push(
      "",
      "## Active strategy",
      `Strategy: ${sc.name}`,
      `Preferred setups: ${sc.preferredSetups.join(", ")}`,
    );
    if (riskLines) lines.push(`Risk parameters: ${riskLines}`);
    if (sc.regimeGuidance) lines.push(`Regime guidance: ${sc.regimeGuidance}`);
    lines.push("Weight your analysis toward these setup types and risk parameters.");
  }

  if (input.traderProfile) {
    const tp = input.traderProfile;
    lines.push(
      "",
      "## Trader profile",
      `Experience: ${tp.experienceLevel}. Capital: $${tp.capitalAmount.toLocaleString()}. Risk appetite: ${tp.riskAppetite}. Goal: ${tp.tradingGoal}.`,
      "Calibrate position sizing, risk commentary, and complexity of the analysis to this profile.",
    );
  }

  const lessons = input.pastLessons?.trim();
  lines.push(
    "",
    "## Past trade lessons",
    lessons && lessons !== "No past reflections available yet."
      ? `${HERMES_PROMPTS.analysis.pastLessonsHeader}\n${lessons}`
      : "No prior lessons available. This is early in the learning loop. Do not invent a lesson.",
  );

  return lines.join("\n");
}

function num(value: number | string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function money(value: number | null): string {
  if (value == null) return "not provided";
  return `$${value.toFixed(2)}`;
}

export function formatPortfolioContext(input: {
  equity: number | null;
  cash: number | null;
  positions: AnalysisPositionFact[];
  focusSymbol: string;
}): string {
  const focus = input.focusSymbol.toUpperCase();
  const lines = [
    `Equity: ${money(input.equity)}. Cash: ${money(input.cash)}. Open positions: ${input.positions.length}.`,
  ];
  if (input.equity == null && input.cash == null) {
    lines.push("Account balances were not provided. Do not invent equity or cash.");
  }
  const held = input.positions.find((row) => row.symbol.toUpperCase() === focus);
  if (held) {
    lines.push(
      `Already hold ${held.quantity} shares of ${focus} at average ${money(num(held.avgEntryPrice))}. Stop ${money(num(held.currentStop))}. Target ${money(num(held.targetPrice))}.`,
    );
  }
  if (input.positions.length === 0) {
    lines.push("No open positions were on file.");
    return lines.join("\n");
  }
  lines.push("Open book:");
  for (const row of input.positions.slice(0, 12)) {
    lines.push(
      `- ${row.symbol.toUpperCase()} qty ${row.quantity} avg ${money(num(row.avgEntryPrice))} stop ${money(num(row.currentStop))}`,
    );
  }
  return lines.join("\n");
}

export function formatRegimeContext(input: {
  regime: string;
  spyChange: number;
  vixLevel: number;
  updatedAt: string;
  confidence: string;
} | null): string {
  if (!input) {
    return "Server regime snapshot was not provided. Say so. Do not invent a regime label. Use momentum-mcp inside the analyst phases for market evidence.";
  }
  return [
    "This is the server decision regime (RISK_ON, MODERATE, CAUTIOUS, or OFF). Do not replace the label. It is not a trade signal by itself.",
    `Label: ${input.regime}. SPY change: ${input.spyChange}. VIX: ${input.vixLevel}. As of: ${input.updatedAt}. Confidence: ${input.confidence}.`,
  ].join("\n");
}
