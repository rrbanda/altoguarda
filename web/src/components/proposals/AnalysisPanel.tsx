"use client";

import { useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Scale,
  Brain,
  Newspaper,
  BarChart3,
  DollarSign,
  MessageCircle,
  ChevronDown,
  Flame,
  Shield,
  Minus,
  Lightbulb,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Types ─────────────────────────────────────────────────────── */

interface RiskPerspective {
  perspective: string;
  recommendation: string;
  reasoning: string;
  confidence?: string;
}

interface RiskAssessment {
  aggressive?: RiskPerspective;
  conservative?: RiskPerspective;
  neutral?: RiskPerspective;
  consensus?: string;
}

interface AnalystReport {
  summary: string;
  signals?: string[];
  score?: string;
}

interface AnalystReports {
  technical?: AnalystReport;
  fundamental?: AnalystReport;
  sentiment?: AnalystReport;
  news?: AnalystReport;
}

interface PastLesson {
  symbol: string;
  setupType: string;
  rMultiple: number;
  thesisOutcome: string;
  lesson: string;
}

interface InstrumentIdentity {
  companyName: string;
  sector: string;
  industry: string;
  exchange: string;
  marketCap?: number;
}

interface AnalysisPanelProps {
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: RiskAssessment;
  analystReports?: AnalystReports;
  confidence?: string;
  timeHorizon?: string;
  convictionRating?: string;
  instrumentIdentity?: InstrumentIdentity | Record<string, unknown>;
  pastLessonsUsed?: PastLesson[] | Array<Record<string, unknown>>;
}

/* ── Sub-components ────────────────────────────────────────────── */

/**
 * 5-tier conviction rating badge — maps to TradingAgents'
 * Buy/Overweight/Hold/Underweight/Sell scale.
 */
function ConvictionBadge({ rating }: { rating: string }) {
  const config: Record<string, { bg: string; text: string; label: string }> = {
    STRONG_BUY: { bg: "bg-emerald-600/20", text: "text-emerald-500", label: "Strong Buy" },
    BUY: { bg: "bg-emerald-500/15", text: "text-emerald-400", label: "Buy" },
    HOLD: { bg: "bg-amber-500/15", text: "text-amber-400", label: "Hold" },
    SELL: { bg: "bg-orange-500/15", text: "text-orange-400", label: "Sell" },
    STRONG_SELL: { bg: "bg-red-500/20", text: "text-red-500", label: "Strong Sell" },
  };

  const c = config[rating.toUpperCase()] ?? { bg: "bg-muted", text: "text-muted-foreground", label: rating };

  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", c.bg, c.text)}>
      <TrendingUp className="h-3 w-3" />
      {c.label}
    </span>
  );
}

function ConfidenceBadge({ level }: { level: string }) {
  const config = {
    HIGH: { bg: "bg-emerald-500/15", text: "text-emerald-500", label: "High Confidence" },
    MEDIUM: { bg: "bg-amber-500/15", text: "text-amber-500", label: "Medium Confidence" },
    LOW: { bg: "bg-red-500/15", text: "text-red-500", label: "Low Confidence" },
  }[level.toUpperCase()] ?? { bg: "bg-muted", text: "text-muted-foreground", label: level };

  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", config.bg, config.text)}>
      <Brain className="h-3 w-3" />
      {config.label}
    </span>
  );
}

function DebateCard({
  side,
  content,
}: {
  side: "bull" | "bear";
  content: string;
}) {
  const isBull = side === "bull";
  return (
    <div
      className={cn(
        "rounded-xl border p-4 transition-all",
        isBull
          ? "border-emerald-500/20 bg-emerald-500/5"
          : "border-red-500/20 bg-red-500/5"
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        {isBull ? (
          <TrendingUp className="h-4 w-4 text-emerald-500" />
        ) : (
          <TrendingDown className="h-4 w-4 text-red-500" />
        )}
        <h4
          className={cn(
            "text-sm font-bold",
            isBull ? "text-emerald-500" : "text-red-500"
          )}
        >
          {isBull ? "Bull Case" : "Bear Case"}
        </h4>
      </div>
      <p className="text-sm leading-relaxed text-foreground/80">{content}</p>
    </div>
  );
}

function RiskPerspectiveCard({ data }: { data: RiskPerspective }) {
  const config = {
    aggressive: { icon: Flame, color: "text-orange-500", bg: "bg-orange-500/10", border: "border-orange-500/20" },
    conservative: { icon: Shield, color: "text-blue-500", bg: "bg-blue-500/10", border: "border-blue-500/20" },
    neutral: { icon: Scale, color: "text-violet-500", bg: "bg-violet-500/10", border: "border-violet-500/20" },
  }[data.perspective.toLowerCase()] ?? { icon: Minus, color: "text-muted-foreground", bg: "bg-muted", border: "border-border" };

  const Icon = config.icon;

  return (
    <div className={cn("rounded-xl border p-3 space-y-2", config.border, config.bg)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon className={cn("h-3.5 w-3.5", config.color)} />
          <span className={cn("text-xs font-bold uppercase tracking-wide", config.color)}>
            {data.perspective}
          </span>
        </div>
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
            data.recommendation?.toLowerCase().includes("proceed") || data.recommendation?.toLowerCase().includes("buy")
              ? "bg-emerald-500/20 text-emerald-500"
              : data.recommendation?.toLowerCase().includes("pass") || data.recommendation?.toLowerCase().includes("reject")
              ? "bg-red-500/20 text-red-500"
              : "bg-amber-500/20 text-amber-500"
          )}
        >
          {data.recommendation}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-foreground/70">{data.reasoning}</p>
    </div>
  );
}

const analystTabConfig = [
  { key: "technical", label: "Technical", icon: BarChart3 },
  { key: "fundamental", label: "Fundamental", icon: DollarSign },
  { key: "sentiment", label: "Sentiment", icon: MessageCircle },
  { key: "news", label: "News", icon: Newspaper },
] as const;

function AnalystTabs({ reports }: { reports: AnalystReports }) {
  const [activeTab, setActiveTab] = useState<string>("technical");
  const availableTabs = analystTabConfig.filter((t) => reports[t.key as keyof AnalystReports]);

  if (availableTabs.length === 0) return null;

  const activeReport = reports[activeTab as keyof AnalystReports];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-1">
        {availableTabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              activeTab === key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="h-3 w-3" />
            {label}
          </button>
        ))}
      </div>
      {activeReport && (
        <div className="rounded-lg border border-border/50 bg-muted/30 p-3 space-y-2">
          <p className="text-sm leading-relaxed text-foreground/80">{activeReport.summary}</p>
          {activeReport.signals && activeReport.signals.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeReport.signals.map((s, i) => (
                <span key={i} className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                  {s}
                </span>
              ))}
            </div>
          )}
          {activeReport.score && (
            <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              Score: {activeReport.score}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Main Component ────────────────────────────────────────────── */

export function AnalysisPanel({
  bullCase,
  bearCase,
  debateSummary,
  riskAssessment,
  analystReports,
  confidence,
  timeHorizon,
  convictionRating,
  instrumentIdentity,
  pastLessonsUsed,
}: AnalysisPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const hasAnalysis = bullCase || bearCase || debateSummary || riskAssessment || analystReports;

  if (!hasAnalysis) return null;

  return (
    <div className="space-y-3">
      {/* Toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between rounded-lg bg-accent/5 px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-accent/10"
      >
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4" />
          <span>Multi-Perspective Analysis</span>
          {convictionRating && <ConvictionBadge rating={convictionRating} />}
          {confidence && <ConfidenceBadge level={confidence} />}
          {timeHorizon && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              {timeHorizon}
            </span>
          )}
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 transition-transform duration-200",
            expanded && "rotate-180"
          )}
        />
      </button>

      {expanded && (
        <div className="space-y-4 animate-in slide-in-from-top-2 duration-200">
          {/* Bull vs Bear Debate */}
          {(bullCase || bearCase) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {bullCase && <DebateCard side="bull" content={bullCase} />}
              {bearCase && <DebateCard side="bear" content={bearCase} />}
            </div>
          )}

          {/* Debate Summary */}
          {debateSummary && (
            <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
              <div className="mb-2 flex items-center gap-2">
                <Scale className="h-4 w-4 text-violet-500" />
                <h4 className="text-sm font-bold text-violet-500">Research Synthesis</h4>
              </div>
              <p className="text-sm leading-relaxed text-foreground/80">{debateSummary}</p>
            </div>
          )}

          {/* 3-Way Risk Assessment */}
          {riskAssessment && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Risk Assessment Panel
              </h4>
              <div className="grid gap-2 sm:grid-cols-3">
                {riskAssessment.aggressive && (
                  <RiskPerspectiveCard data={{ ...riskAssessment.aggressive, perspective: "Aggressive" }} />
                )}
                {riskAssessment.conservative && (
                  <RiskPerspectiveCard data={{ ...riskAssessment.conservative, perspective: "Conservative" }} />
                )}
                {riskAssessment.neutral && (
                  <RiskPerspectiveCard data={{ ...riskAssessment.neutral, perspective: "Neutral" }} />
                )}
              </div>
              {riskAssessment.consensus && (
                <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-semibold">Consensus:</span> {riskAssessment.consensus}
                </div>
              )}
            </div>
          )}

          {/* Analyst Reports */}
          {analystReports && <AnalystTabs reports={analystReports} />}

          {/* Instrument Identity */}
          {instrumentIdentity && (() => {
            const id = instrumentIdentity as InstrumentIdentity;
            return (
              <div className="flex flex-wrap gap-2">
                {id.sector && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {id.sector}
                  </span>
                )}
                {id.industry && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {id.industry}
                  </span>
                )}
                {id.exchange && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {id.exchange}
                  </span>
                )}
                {id.marketCap && (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Mkt Cap: ${(id.marketCap / 1e9).toFixed(1)}B
                  </span>
                )}
              </div>
            );
          })()}

          {/* Past Lessons Used */}
          {pastLessonsUsed && pastLessonsUsed.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Past Lessons Applied
              </h4>
              <div className="space-y-1.5">
                {(pastLessonsUsed as PastLesson[]).map((lesson, i) => {
                  const rMult = Number(lesson.rMultiple) || 0;
                  return (
                    <div key={i} className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2">
                      <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className="font-semibold text-foreground">{lesson.symbol}</span>
                          <span className="text-muted-foreground">{lesson.setupType}</span>
                          <span className={cn("font-mono", rMult >= 0 ? "text-emerald-500" : "text-red-500")}>
                            {rMult >= 0 ? "+" : ""}{rMult.toFixed(2)}R
                          </span>
                          <span className="text-muted-foreground">{lesson.thesisOutcome}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-foreground/70">{lesson.lesson}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
