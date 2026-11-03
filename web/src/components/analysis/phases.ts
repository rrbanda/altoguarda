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
}

export const PHASES: PhaseConfig[] = [
  {
    key: "technical",
    label: "Technical",
    shortLabel: "Tech",
    icon: BarChart3,
    color: "text-blue-500",
    description: "Charts, trend structure, volume, relative strength",
  },
  {
    key: "fundamental",
    label: "Fundamental",
    shortLabel: "Fund",
    icon: DollarSign,
    color: "text-emerald-500",
    description: "Earnings, revenue, margins, valuation multiples",
  },
  {
    key: "sentiment",
    label: "Sentiment",
    shortLabel: "Sent",
    icon: MessageCircle,
    color: "text-violet-500",
    description: "Options flow, put/call ratio, short interest",
  },
  {
    key: "news",
    label: "News",
    shortLabel: "News",
    icon: Newspaper,
    color: "text-amber-500",
    description: "SEC filings, catalysts, sector trends",
  },
  {
    key: "debate",
    label: "Debate",
    shortLabel: "Debate",
    icon: Scale,
    color: "text-rose-500",
    description: "Bull / bear adversarial debate + synthesis",
  },
  {
    key: "risk",
    label: "Risk",
    shortLabel: "Risk",
    icon: Shield,
    color: "text-orange-500",
    description: "Aggressive, conservative, and neutral risk views",
  },
  {
    key: "lessons",
    label: "Lessons",
    shortLabel: "Lessons",
    icon: Lightbulb,
    color: "text-yellow-500",
    description: "Past trades informing this decision",
  },
];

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
