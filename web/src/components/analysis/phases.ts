import {
  BarChart3,
  DollarSign,
  MessageCircle,
  Newspaper,
  Scale,
  Shield,
  Lightbulb,
  type LucideIcon,
} from "lucide-react";
import type { AnalysisViewEntry } from "@/lib/analysis/run-to-entry";
import { hasAnalysisContent } from "@/lib/analysis/run-to-entry";

export type PhaseKey =
  | "technical"
  | "fundamental"
  | "sentiment"
  | "news"
  | "debate"
  | "risk"
  | "lessons";

export interface PhaseConfig {
  key: PhaseKey;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  color: string;
  description: string;
  persona: string;
  personaDescription: string;
  accentColor: string;
  estimatedDurationSec: number;
}

export const PHASES: PhaseConfig[] = [
  {
    key: "technical",
    label: "Technical",
    shortLabel: "Tech",
    icon: BarChart3,
    color: "text-blue-500",
    description: "Charts, trend structure, volume, relative strength",
    persona: "Technical Analyst",
    personaDescription: "Reads price action, trend structure, and volume patterns",
    accentColor: "#3b82f6",
    estimatedDurationSec: 45,
  },
  {
    key: "fundamental",
    label: "Fundamental",
    shortLabel: "Fund",
    icon: DollarSign,
    color: "text-emerald-500",
    description: "Earnings, revenue, margins, valuation multiples",
    persona: "Fundamental Analyst",
    personaDescription: "Evaluates earnings quality, growth, and valuation",
    accentColor: "#10b981",
    estimatedDurationSec: 40,
  },
  {
    key: "sentiment",
    label: "Sentiment",
    shortLabel: "Sent",
    icon: MessageCircle,
    color: "text-violet-500",
    description: "Options flow, put/call ratio, short interest",
    persona: "Sentiment Analyst",
    personaDescription: "Tracks options flow, institutional positioning, and crowd behavior",
    accentColor: "#8b5cf6",
    estimatedDurationSec: 30,
  },
  {
    key: "news",
    label: "News",
    shortLabel: "News",
    icon: Newspaper,
    color: "text-amber-500",
    description: "SEC filings, catalysts, sector trends",
    persona: "News Analyst",
    personaDescription: "Scans catalysts, filings, and sector developments",
    accentColor: "#f59e0b",
    estimatedDurationSec: 25,
  },
  {
    key: "debate",
    label: "Debate",
    shortLabel: "Debate",
    icon: Scale,
    color: "text-rose-500",
    description: "Bull / bear adversarial debate + synthesis",
    persona: "Research Manager",
    personaDescription: "Moderates the bull/bear adversarial debate and synthesizes findings",
    accentColor: "#f43f5e",
    estimatedDurationSec: 50,
  },
  {
    key: "risk",
    label: "Risk",
    shortLabel: "Risk",
    icon: Shield,
    color: "text-orange-500",
    description: "Aggressive, conservative, and neutral risk views",
    persona: "Risk Committee",
    personaDescription: "Three risk profiles assess position sizing, stops, and conviction",
    accentColor: "#f97316",
    estimatedDurationSec: 40,
  },
  {
    key: "lessons",
    label: "Lessons",
    shortLabel: "Lessons",
    icon: Lightbulb,
    color: "text-yellow-500",
    description: "Past trades informing this decision",
    persona: "Learning Loop",
    personaDescription: "Recalls past trade reflections and applies lessons learned",
    accentColor: "#eab308",
    estimatedDurationSec: 0,
  },
];

export const TOOL_DISPLAY_NAMES: Record<string, string> = {
  get_historical_data: "Fetching historical price bars",
  analyze_technicals: "Running technical indicator analysis",
  detect_patterns: "Detecting chart patterns",
  get_stock_fundamentals: "Pulling fundamental data",
  scan_earnings_radar: "Scanning earnings calendar",
  fetch_ticker_news: "Searching recent news",
  detect_macro_regime: "Assessing market regime",
  get_market_summary: "Reading market summary",
  generate_chart: "Generating chart visualization",
  get_stock_latest_quote: "Getting latest quote",
  get_earnings_calendar: "Checking earnings dates",
  get_stock_overview: "Pulling stock overview",
  get_company_profile: "Reading company profile",
  get_options_chain: "Scanning options chain",
  get_insider_trades: "Checking insider activity",
  get_institutional_holders: "Reviewing institutional holdings",
};

/** Live SSE phases — lessons are prompt-injected, not streamed. */
export const LIVE_PHASES = PHASES.filter((p) => p.key !== "lessons");

export type AnalysisEntry = AnalysisViewEntry;

export function phaseHasData(entry: AnalysisEntry, key: PhaseKey): boolean {
  switch (key) {
    case "technical":
      return !!entry.analystReports?.technical;
    case "fundamental":
      return !!entry.analystReports?.fundamental;
    case "sentiment":
      return !!entry.analystReports?.sentiment;
    case "news":
      return !!entry.analystReports?.news;
    case "debate":
      return !!(entry.bullCase || entry.bearCase || entry.debateSummary);
    case "risk":
      return !!entry.riskAssessment;
    case "lessons":
      return !!(entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0);
  }
}

export function completedPhaseCount(entry: AnalysisEntry): number {
  return PHASES.filter((p) => phaseHasData(entry, p.key)).length;
}

export function hasAnyAnalysis(entry: AnalysisEntry): boolean {
  return hasAnalysisContent(entry) || completedPhaseCount(entry) > 0;
}

export function firstFilledPhase(entry: AnalysisEntry): PhaseKey | null {
  const found = PHASES.find((p) => phaseHasData(entry, p.key));
  return found?.key ?? null;
}

export function phaseMetric(entry: AnalysisEntry, key: PhaseKey): string {
  switch (key) {
    case "technical":
      return entry.analystReports?.technical?.score ?? "";
    case "fundamental":
      return entry.analystReports?.fundamental?.score ?? "";
    case "sentiment":
      return entry.analystReports?.sentiment?.score ?? "";
    case "news":
      return entry.analystReports?.news?.score ?? "";
    case "debate":
      return entry.bullCase && entry.bearCase ? "2 rounds" : "";
    case "risk": {
      const ra = entry.riskAssessment;
      if (!ra) return "";
      const count = [ra.aggressive, ra.conservative, ra.neutral].filter(Boolean).length;
      return `${count}/3`;
    }
    case "lessons":
      return entry.pastLessonsUsed ? `${entry.pastLessonsUsed.length}` : "";
  }
}

export function rewardToRisk(entry: AnalysisEntry): string | null {
  if (!entry.targetPrice || !entry.entryPrice || !entry.stopPrice) return null;
  const risk = entry.entryPrice - entry.stopPrice;
  if (risk <= 0) return null;
  return ((entry.targetPrice - entry.entryPrice) / risk).toFixed(1);
}

export function trimEphemeralLine(text: string, maxLen = 280): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1)}…`;
}
