"use client";

import {
  Brain,
  BarChart3,
  DollarSign,
  MessageCircle,
  Newspaper,
  TrendingUp,
  TrendingDown,
  Scale,
  Flame,
  Shield,
  Lightbulb,
  Clock,
  Target,
  FileText,
  AlertTriangle,
} from "lucide-react";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useProposals } from "@/lib/hooks/use-proposals";
import { useState } from "react";

/* ── Types ──────────────────────────────────────────────── */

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

interface AnalysisEntry {
  proposalId: string;
  symbol: string;
  companyName?: string;
  side: string;
  setupType: string;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  convictionRating?: string;
  confidence?: string;
  timeHorizon?: string;
  rationale?: string;
  bullCase?: string;
  bearCase?: string;
  debateSummary?: string;
  riskAssessment?: RiskAssessment;
  analystReports?: AnalystReports;
  instrumentIdentity?: InstrumentIdentity;
  pastLessonsUsed?: PastLesson[];
  status: string;
  createdAt: string;
}

/* ── Conviction Badge ───────────────────────────────────── */

const convictionConfig: Record<string, { bg: string; text: string; label: string }> = {
  STRONG_BUY: { bg: "bg-emerald-600/20", text: "text-emerald-500", label: "Strong Buy" },
  BUY: { bg: "bg-emerald-500/15", text: "text-emerald-400", label: "Buy" },
  HOLD: { bg: "bg-amber-500/15", text: "text-amber-400", label: "Hold" },
  UNDERWEIGHT: { bg: "bg-orange-500/15", text: "text-orange-400", label: "Underweight" },
  SELL: { bg: "bg-red-500/20", text: "text-red-500", label: "Sell" },
};

function ConvictionBadge({ rating }: { rating: string }) {
  const c = convictionConfig[rating.toUpperCase()] ?? {
    bg: "bg-muted",
    text: "text-muted-foreground",
    label: rating,
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", c.bg, c.text)}>
      <TrendingUp className="h-3 w-3" />
      {c.label}
    </span>
  );
}

/* ── Analyst Persona Cards ──────────────────────────────── */

const analystPersonas = [
  {
    key: "technical" as const,
    label: "Technical Analyst",
    description: "Chart patterns, trend structure, volume, relative strength",
    icon: BarChart3,
    color: "text-blue-500",
    border: "border-blue-500/20",
    bg: "bg-blue-500/5",
    accentBg: "bg-blue-500/10",
  },
  {
    key: "fundamental" as const,
    label: "Fundamental Analyst",
    description: "Earnings growth, revenue, margins, valuation multiples",
    icon: DollarSign,
    color: "text-emerald-500",
    border: "border-emerald-500/20",
    bg: "bg-emerald-500/5",
    accentBg: "bg-emerald-500/10",
  },
  {
    key: "sentiment" as const,
    label: "Sentiment Analyst",
    description: "Options flow, put/call ratio, social sentiment, short interest",
    icon: MessageCircle,
    color: "text-violet-500",
    border: "border-violet-500/20",
    bg: "bg-violet-500/5",
    accentBg: "bg-violet-500/10",
  },
  {
    key: "news" as const,
    label: "News Analyst",
    description: "SEC filings, earnings calls, catalysts, industry developments",
    icon: Newspaper,
    color: "text-amber-500",
    border: "border-amber-500/20",
    bg: "bg-amber-500/5",
    accentBg: "bg-amber-500/10",
  },
];

function AnalystCard({
  persona,
  report,
}: {
  persona: (typeof analystPersonas)[number];
  report: AnalystReport;
}) {
  const Icon = persona.icon;
  return (
    <div className={cn("rounded-xl border p-4 space-y-3", persona.border, persona.bg)}>
      <div className="flex items-center gap-2">
        <div className={cn("rounded-lg p-1.5", persona.accentBg)}>
          <Icon className={cn("h-4 w-4", persona.color)} />
        </div>
        <div>
          <h4 className={cn("text-sm font-bold", persona.color)}>{persona.label}</h4>
          <p className="text-[10px] text-muted-foreground">{persona.description}</p>
        </div>
        {report.score && (
          <span className={cn("ml-auto rounded-md px-2 py-0.5 text-xs font-bold", persona.accentBg, persona.color)}>
            {report.score}
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-foreground/80">{report.summary}</p>
      {report.signals && report.signals.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {report.signals.map((s, i) => (
            <span
              key={i}
              className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", persona.accentBg, persona.color)}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Risk Perspective Card ──────────────────────────────── */

const riskConfig: Record<string, { icon: typeof Flame; color: string; bg: string; border: string }> = {
  aggressive: { icon: Flame, color: "text-orange-500", bg: "bg-orange-500/10", border: "border-orange-500/20" },
  conservative: { icon: Shield, color: "text-blue-500", bg: "bg-blue-500/10", border: "border-blue-500/20" },
  neutral: { icon: Scale, color: "text-violet-500", bg: "bg-violet-500/10", border: "border-violet-500/20" },
};

function RiskCard({ data, label }: { data: RiskPerspective; label: string }) {
  const config = riskConfig[label.toLowerCase()] ?? riskConfig.neutral;
  const Icon = config.icon;

  return (
    <div className={cn("rounded-xl border p-3 space-y-2", config.border, config.bg)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon className={cn("h-3.5 w-3.5", config.color)} />
          <span className={cn("text-xs font-bold uppercase tracking-wide", config.color)}>
            {label}
          </span>
        </div>
        <span
          className={cn(
            "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
            data.recommendation?.toLowerCase().includes("proceed") ||
              data.recommendation?.toLowerCase().includes("buy")
              ? "bg-emerald-500/20 text-emerald-500"
              : data.recommendation?.toLowerCase().includes("pass") ||
                  data.recommendation?.toLowerCase().includes("reject")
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

/* ── Pipeline Navigation ────────────────────────────────── */

const pipelineSteps = [
  { id: "technical", num: 1, label: "Technical", sub: "Charts & RS", color: "blue" },
  { id: "fundamental", num: 2, label: "Fundamental", sub: "Earnings & Value", color: "emerald" },
  { id: "sentiment", num: 3, label: "Sentiment", sub: "Flow & Social", color: "violet" },
  { id: "news", num: 4, label: "News", sub: "SEC & Catalysts", color: "amber" },
  { id: "debate", num: 5, label: "Bull/Bear", sub: "Adversarial", color: "accent" },
  { id: "risk", num: 6, label: "Risk Panel", sub: "3-Way Verdict", color: "accent" },
] as const;

const stepColors: Record<string, { circle: string; circleText: string; hoverBg: string; activeBg: string }> = {
  blue: { circle: "bg-blue-500/20", circleText: "text-blue-500", hoverBg: "hover:bg-blue-500/10", activeBg: "bg-blue-500/10" },
  emerald: { circle: "bg-emerald-500/20", circleText: "text-emerald-500", hoverBg: "hover:bg-emerald-500/10", activeBg: "bg-emerald-500/10" },
  violet: { circle: "bg-violet-500/20", circleText: "text-violet-500", hoverBg: "hover:bg-violet-500/10", activeBg: "bg-violet-500/10" },
  amber: { circle: "bg-amber-500/20", circleText: "text-amber-500", hoverBg: "hover:bg-amber-500/10", activeBg: "bg-amber-500/10" },
  accent: { circle: "bg-accent/20", circleText: "text-accent", hoverBg: "hover:bg-accent/10", activeBg: "bg-accent/10" },
};

function hasStepData(entry: AnalysisEntry, stepId: string): boolean {
  switch (stepId) {
    case "technical": return !!entry.analystReports?.technical;
    case "fundamental": return !!entry.analystReports?.fundamental;
    case "sentiment": return !!entry.analystReports?.sentiment;
    case "news": return !!entry.analystReports?.news;
    case "debate": return !!(entry.bullCase || entry.bearCase || entry.debateSummary);
    case "risk": return !!entry.riskAssessment;
    default: return false;
  }
}

function PipelineNav({ analyses }: { analyses: AnalysisEntry[] }) {
  const firstEntry = analyses[0];

  const scrollToSection = (stepId: string) => {
    const el = document.getElementById(`section-${stepId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.add("ring-2", "ring-accent/50");
      setTimeout(() => el.classList.remove("ring-2", "ring-accent/50"), 2000);
    }
  };

  return (
    <div className="flex items-center gap-2 overflow-x-auto rounded-xl border border-border/50 bg-muted/20 px-3 py-2.5">
      {pipelineSteps.map((step, i) => {
        const colors = stepColors[step.color];
        const filled = firstEntry ? hasStepData(firstEntry, step.id) : false;

        return (
          <div key={step.id} className="flex shrink-0 items-center gap-2">
            {i > 0 && (
              <div className={cn("h-px w-4", filled ? "bg-border" : "bg-border/30")} />
            )}
            <button
              onClick={() => scrollToSection(step.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2 py-1.5 transition-all",
                filled
                  ? cn(colors.hoverBg, "cursor-pointer")
                  : "opacity-40 cursor-default"
              )}
              disabled={!filled}
              title={filled ? `Scroll to ${step.label} section` : `${step.label}: no data yet`}
            >
              <div className={cn(
                "flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold transition-all",
                filled ? cn(colors.circle, colors.circleText) : "bg-muted/50 text-muted-foreground"
              )}>
                {filled ? "✓" : step.num}
              </div>
              <div className="text-xs">
                <div className={cn("font-semibold", filled ? "text-foreground" : "text-muted-foreground")}>
                  {step.label}
                </div>
                <div className="text-muted-foreground">{step.sub}</div>
              </div>
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ── Full Analysis Card ────────────────────────────────── */

function AnalysisCard({ entry }: { entry: AnalysisEntry }) {
  const hasAnalysts = entry.analystReports && Object.keys(entry.analystReports).length > 0;
  const hasDebate = entry.bullCase || entry.bearCase;
  const hasRisk = entry.riskAssessment;
  const rr =
    entry.targetPrice && entry.entryPrice && entry.stopPrice
      ? ((entry.targetPrice - entry.entryPrice) / (entry.entryPrice - entry.stopPrice)).toFixed(1)
      : null;

  return (
    <Card className="space-y-5 p-5">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-foreground">{entry.symbol}</h2>
            {entry.convictionRating && <ConvictionBadge rating={entry.convictionRating} />}
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
                entry.status === "PENDING"
                  ? "bg-amber-500/15 text-amber-400"
                  : entry.status === "APPROVED"
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-muted text-muted-foreground"
              )}
            >
              {entry.status}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {entry.companyName && <span>{entry.companyName}</span>}
            {entry.instrumentIdentity?.sector && (
              <span className="rounded bg-muted px-1.5 py-0.5">{entry.instrumentIdentity.sector}</span>
            )}
            {entry.instrumentIdentity?.industry && (
              <span className="rounded bg-muted px-1.5 py-0.5">{entry.instrumentIdentity.industry}</span>
            )}
            {entry.timeHorizon && (
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {entry.timeHorizon}
              </span>
            )}
          </div>
        </div>
        <div className="text-right space-y-1">
          <div className="flex items-center gap-4 text-xs">
            <span>
              <span className="text-muted-foreground">Entry</span>{" "}
              <span className="font-semibold text-foreground">{formatCurrency(entry.entryPrice)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Stop</span>{" "}
              <span className="font-semibold text-loss">{formatCurrency(entry.stopPrice)}</span>
            </span>
            <span>
              <span className="text-muted-foreground">Target</span>{" "}
              <span className="font-semibold text-profit">{formatCurrency(entry.targetPrice)}</span>
            </span>
            {rr && (
              <span>
                <span className="text-muted-foreground">R:R</span>{" "}
                <span className="font-semibold text-accent">{rr}:1</span>
              </span>
            )}
          </div>
          <Link
            href="/proposals"
            className="text-[10px] text-accent hover:underline"
          >
            View Proposal →
          </Link>
        </div>
      </div>

      {/* Rationale */}
      {entry.rationale && (
        <div className="rounded-lg bg-muted/30 border border-border/50 px-4 py-3">
          <p className="text-sm leading-relaxed text-foreground/80">{entry.rationale}</p>
        </div>
      )}

      {/* ── Four Analyst Persona Reports ──────────────── */}
      {hasAnalysts && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Brain className="h-3.5 w-3.5" />
            Analyst Panel — Four Independent Perspectives
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {analystPersonas.map((persona) => {
              const report = entry.analystReports?.[persona.key];
              if (!report) return null;
              return (
                <div key={persona.key} id={`section-${persona.key}`} className="scroll-mt-20 rounded-xl transition-all duration-500">
                  <AnalystCard persona={persona} report={report} />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Bull vs Bear Debate ──────────────────────── */}
      {hasDebate && (
        <div id="section-debate" className="scroll-mt-20 space-y-3 rounded-xl transition-all duration-500">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Scale className="h-3.5 w-3.5" />
            Bull / Bear Debate — Two-Round Adversarial Analysis
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {entry.bullCase && (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-emerald-500" />
                  <h4 className="text-sm font-bold text-emerald-500">Bull Case</h4>
                </div>
                <p className="text-sm leading-relaxed text-foreground/80">{entry.bullCase}</p>
              </div>
            )}
            {entry.bearCase && (
              <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <TrendingDown className="h-4 w-4 text-red-500" />
                  <h4 className="text-sm font-bold text-red-500">Bear Case</h4>
                </div>
                <p className="text-sm leading-relaxed text-foreground/80">{entry.bearCase}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Research Synthesis ───────────────────────── */}
      {entry.debateSummary && (
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <Scale className="h-4 w-4 text-violet-500" />
            <h4 className="text-sm font-bold text-violet-500">Research Manager Synthesis</h4>
          </div>
          <p className="text-sm leading-relaxed text-foreground/80">{entry.debateSummary}</p>
        </div>
      )}

      {/* ── Three-Way Risk Panel ─────────────────────── */}
      {hasRisk && (
        <div id="section-risk" className="scroll-mt-20 space-y-3 rounded-xl transition-all duration-500">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Shield className="h-3.5 w-3.5" />
            Risk Assessment Panel — Three-Way Debate
          </h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {entry.riskAssessment?.aggressive && (
              <RiskCard data={entry.riskAssessment.aggressive} label="Aggressive" />
            )}
            {entry.riskAssessment?.conservative && (
              <RiskCard data={entry.riskAssessment.conservative} label="Conservative" />
            )}
            {entry.riskAssessment?.neutral && (
              <RiskCard data={entry.riskAssessment.neutral} label="Neutral" />
            )}
          </div>
          {entry.riskAssessment?.consensus && (
            <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-semibold">Consensus:</span> {entry.riskAssessment.consensus}
            </div>
          )}
        </div>
      )}

      {/* ── Past Lessons Applied ─────────────────────── */}
      {entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Lightbulb className="h-3.5 w-3.5" />
            Past Lessons Applied (Memory Recall)
          </h3>
          <div className="space-y-1.5">
            {entry.pastLessonsUsed.map((lesson, i) => {
              const rMult = Number(lesson.rMultiple) || 0;
              return (
                <div key={i} className="flex items-start gap-2 rounded-lg bg-muted/30 px-3 py-2">
                  <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="font-semibold text-foreground">{lesson.symbol}</span>
                      <span className="text-muted-foreground">{lesson.setupType}</span>
                      <span
                        className={cn(
                          "font-mono",
                          rMult >= 0 ? "text-emerald-500" : "text-red-500"
                        )}
                      >
                        {rMult >= 0 ? "+" : ""}
                        {rMult.toFixed(2)}R
                      </span>
                      <span className="text-muted-foreground">{lesson.thesisOutcome}</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-foreground/70">
                      {lesson.lesson}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

/* ── Page ────────────────────────────────────────────────── */

export default function AnalysisPage() {
  const { data, isLoading } = useProposals({ limit: 50 });
  const [filter, setFilter] = useState<"all" | "with-analysis">("all");

  const proposals = (data?.proposals ?? []) as unknown as AnalysisEntry[];

  const analyses =
    filter === "with-analysis"
      ? proposals.filter(
          (p) =>
            p.analystReports ||
            p.bullCase ||
            p.bearCase ||
            p.riskAssessment
        )
      : proposals;

  const withAnalysisCount = proposals.filter(
    (p) => p.analystReports || p.bullCase || p.bearCase || p.riskAssessment
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Analysis</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Multi-perspective analysis for each trade candidate — four independent analyst personas,
            adversarial bull/bear debate, and three-way risk assessment.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-1">
          <button
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              filter === "all"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            All ({proposals.length})
          </button>
          <button
            onClick={() => setFilter("with-analysis")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
              filter === "with-analysis"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            With Analysis ({withAnalysisCount})
          </button>
        </div>
      </div>

      {/* Interactive Pipeline — clickable steps scroll to sections */}
      <PipelineNav analyses={analyses} />

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-64 w-full rounded-xl" />
          ))}
        </div>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={Brain}
          title="No analyses yet"
          description="When the agent evaluates trade candidates, each one goes through a 6-phase multi-perspective analysis with four independent analyst personas, adversarial debate, and risk panel. Results will appear here."
        />
      ) : (
        <div className="space-y-6">
          {analyses.map((entry) => (
            <AnalysisCard key={entry.proposalId} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
