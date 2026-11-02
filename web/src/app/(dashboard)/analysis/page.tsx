"use client";

import { useState } from "react";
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
  ChevronRight,
  CheckCircle2,
  Circle,
  ArrowUpRight,
} from "lucide-react";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useProposals } from "@/lib/hooks/use-proposals";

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

/* ── Phase definitions ──────────────────────────────────── */

type PhaseKey = "overview" | "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk" | "lessons";

const phases: { key: PhaseKey; label: string; icon: typeof Brain; color: string }[] = [
  { key: "overview", label: "Verdict", icon: Brain, color: "text-accent" },
  { key: "technical", label: "Technical", icon: BarChart3, color: "text-blue-500" },
  { key: "fundamental", label: "Fundamental", icon: DollarSign, color: "text-emerald-500" },
  { key: "sentiment", label: "Sentiment", icon: MessageCircle, color: "text-violet-500" },
  { key: "news", label: "News", icon: Newspaper, color: "text-amber-500" },
  { key: "debate", label: "Debate", icon: Scale, color: "text-rose-500" },
  { key: "risk", label: "Risk", icon: Shield, color: "text-orange-500" },
  { key: "lessons", label: "Lessons", icon: Lightbulb, color: "text-yellow-500" },
];

function phaseHasData(entry: AnalysisEntry, key: PhaseKey): boolean {
  switch (key) {
    case "overview": return true;
    case "technical": return !!entry.analystReports?.technical;
    case "fundamental": return !!entry.analystReports?.fundamental;
    case "sentiment": return !!entry.analystReports?.sentiment;
    case "news": return !!entry.analystReports?.news;
    case "debate": return !!(entry.bullCase || entry.bearCase || entry.debateSummary);
    case "risk": return !!entry.riskAssessment;
    case "lessons": return !!(entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0);
    default: return false;
  }
}

function completedPhaseCount(entry: AnalysisEntry): number {
  return phases.filter((p) => p.key !== "overview" && phaseHasData(entry, p.key)).length;
}

/* ── Conviction config ──────────────────────────────────── */

const convictionStyles: Record<string, { bg: string; text: string; label: string; ring: string }> = {
  STRONG_BUY: { bg: "bg-emerald-500/10", text: "text-emerald-500", label: "Strong Buy", ring: "ring-emerald-500/30" },
  BUY: { bg: "bg-emerald-400/10", text: "text-emerald-400", label: "Buy", ring: "ring-emerald-400/30" },
  HOLD: { bg: "bg-amber-500/10", text: "text-amber-400", label: "Hold", ring: "ring-amber-400/30" },
  UNDERWEIGHT: { bg: "bg-orange-500/10", text: "text-orange-400", label: "Underweight", ring: "ring-orange-400/30" },
  SELL: { bg: "bg-red-500/10", text: "text-red-500", label: "Sell", ring: "ring-red-500/30" },
};

/* ── Phase content renderers ────────────────────────────── */

function OverviewTab({ entry }: { entry: AnalysisEntry }) {
  const rr = entry.targetPrice && entry.entryPrice && entry.stopPrice
    ? ((entry.targetPrice - entry.entryPrice) / (entry.entryPrice - entry.stopPrice)).toFixed(1)
    : null;

  return (
    <div className="space-y-5">
      {/* Rationale */}
      {entry.rationale && (
        <p className="text-sm leading-relaxed text-foreground/80">{entry.rationale}</p>
      )}

      {/* Trade levels */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Entry", value: formatCurrency(entry.entryPrice), color: "text-foreground" },
          { label: "Stop", value: formatCurrency(entry.stopPrice), color: "text-loss" },
          { label: "Target", value: formatCurrency(entry.targetPrice), color: "text-profit" },
          { label: "R:R", value: rr ? `${rr}:1` : "—", color: "text-accent" },
        ].map((item) => (
          <div key={item.label} className="rounded-lg bg-muted/30 px-3 py-2.5 text-center">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{item.label}</div>
            <div className={cn("mt-0.5 text-sm font-semibold", item.color)}>{item.value}</div>
          </div>
        ))}
      </div>

      {/* Research synthesis — the verdict explanation */}
      {entry.debateSummary && (
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Research Manager Verdict</div>
          <p className="text-sm leading-relaxed text-foreground/70">{entry.debateSummary}</p>
        </div>
      )}

      {/* Risk consensus */}
      {entry.riskAssessment?.consensus && (
        <div className="rounded-lg border border-border/50 bg-muted/20 px-3 py-2">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Risk Consensus</div>
          <p className="mt-0.5 text-sm text-foreground/80">{entry.riskAssessment.consensus}</p>
        </div>
      )}
    </div>
  );
}

function AnalystTab({ report, persona }: {
  report: AnalystReport;
  persona: { label: string; color: string; icon: typeof Brain; desc: string };
}) {
  const Icon = persona.icon;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className={cn("h-4 w-4", persona.color)} />
          <span className={cn("text-sm font-semibold", persona.color)}>{persona.label} Analyst</span>
        </div>
        {report.score && (
          <span className={cn("rounded-md px-2.5 py-1 text-xs font-bold", persona.color, "bg-current/10")}
            style={{ backgroundColor: "color-mix(in srgb, currentColor 10%, transparent)" }}>
            {report.score}
          </span>
        )}
      </div>

      <p className="text-sm leading-relaxed text-foreground/80">{report.summary}</p>

      {report.signals && report.signals.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {report.signals.map((s, i) => (
            <span key={i} className="rounded-full border border-border/50 bg-muted/40 px-2.5 py-0.5 text-[11px] font-medium text-foreground/70">
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DebateTab({ entry }: { entry: AnalysisEntry }) {
  return (
    <div className="space-y-4">
      {entry.bullCase && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-500">Bull Case</span>
          </div>
          <p className="text-sm leading-relaxed text-foreground/80">{entry.bullCase}</p>
        </div>
      )}

      {entry.bullCase && entry.bearCase && <div className="border-t border-border/50" />}

      {entry.bearCase && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="h-3.5 w-3.5 text-red-500" />
            <span className="text-xs font-bold uppercase tracking-wider text-red-500">Bear Case</span>
          </div>
          <p className="text-sm leading-relaxed text-foreground/80">{entry.bearCase}</p>
        </div>
      )}

      {entry.debateSummary && (
        <>
          <div className="border-t border-border/50" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Scale className="h-3.5 w-3.5 text-violet-500" />
              <span className="text-xs font-bold uppercase tracking-wider text-violet-500">Synthesis</span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/80">{entry.debateSummary}</p>
          </div>
        </>
      )}
    </div>
  );
}

function RiskTab({ assessment }: { assessment: RiskAssessment }) {
  const perspectives = [
    { key: "aggressive", data: assessment.aggressive, icon: Flame, color: "text-orange-500", label: "Aggressive" },
    { key: "conservative", data: assessment.conservative, icon: Shield, color: "text-blue-500", label: "Conservative" },
    { key: "neutral", data: assessment.neutral, icon: Scale, color: "text-violet-500", label: "Neutral" },
  ].filter((p) => p.data);

  return (
    <div className="space-y-3">
      {perspectives.map(({ key, data, icon: Icon, color, label }) => (
        <div key={key} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Icon className={cn("h-3.5 w-3.5", color)} />
              <span className={cn("text-xs font-bold uppercase tracking-wider", color)}>{label}</span>
            </div>
            <span className={cn(
              "rounded px-2 py-0.5 text-[10px] font-bold uppercase",
              data!.recommendation?.toLowerCase().includes("proceed") || data!.recommendation?.toLowerCase().includes("buy")
                ? "bg-emerald-500/15 text-emerald-500"
                : data!.recommendation?.toLowerCase().includes("pass") || data!.recommendation?.toLowerCase().includes("reject")
                  ? "bg-red-500/15 text-red-500"
                  : "bg-amber-500/15 text-amber-500"
            )}>
              {data!.recommendation}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-foreground/70">{data!.reasoning}</p>
          {key !== "neutral" && <div className="border-t border-border/30" />}
        </div>
      ))}

      {assessment.consensus && (
        <div className="rounded-lg bg-muted/30 px-3 py-2 text-xs text-foreground/70">
          <span className="font-semibold text-foreground/90">Consensus:</span> {assessment.consensus}
        </div>
      )}
    </div>
  );
}

function LessonsTab({ lessons }: { lessons: PastLesson[] }) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Past trades recalled by the agent to inform this analysis.
      </p>
      {lessons.map((lesson, i) => {
        const rMult = Number(lesson.rMultiple) || 0;
        return (
          <div key={i} className="space-y-1 rounded-lg bg-muted/20 px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-foreground">{lesson.symbol}</span>
              <span className="text-muted-foreground">{lesson.setupType}</span>
              <span className={cn("font-mono font-semibold", rMult >= 0 ? "text-emerald-500" : "text-red-500")}>
                {rMult >= 0 ? "+" : ""}{rMult.toFixed(1)}R
              </span>
              <span className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase",
                lesson.thesisOutcome === "CONFIRMED" ? "bg-emerald-500/15 text-emerald-500"
                  : lesson.thesisOutcome === "INVALIDATED" ? "bg-red-500/15 text-red-500"
                  : "bg-amber-500/15 text-amber-500"
              )}>
                {lesson.thesisOutcome}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/70">{lesson.lesson}</p>
          </div>
        );
      })}
    </div>
  );
}

/* ── Analysis Card (redesigned) ────────────────────────── */

function AnalysisCard({ entry }: { entry: AnalysisEntry }) {
  const [activePhase, setActivePhase] = useState<PhaseKey>("overview");
  const hasAnalysis = entry.analystReports || entry.bullCase || entry.bearCase || entry.riskAssessment;
  const completed = completedPhaseCount(entry);
  const total = phases.length - 1; // exclude overview
  const conviction = entry.convictionRating
    ? convictionStyles[entry.convictionRating.toUpperCase()]
    : null;

  const analystDescs: Record<string, string> = {
    technical: "Chart patterns, trend structure, volume, relative strength",
    fundamental: "Earnings growth, revenue, margins, valuation multiples",
    sentiment: "Options flow, put/call ratio, social sentiment, short interest",
    news: "SEC filings, earnings calls, catalysts, industry developments",
  };

  return (
    <Card className="overflow-hidden">
      {/* ── Hero: Symbol + Conviction + Meta ──────────── */}
      <div className="flex items-start justify-between px-5 pt-5 pb-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{entry.symbol}</h2>
            {conviction && (
              <span className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1",
                conviction.bg, conviction.text, conviction.ring
              )}>
                <TrendingUp className="h-3 w-3" />
                {conviction.label}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {entry.companyName && <span>{entry.companyName}</span>}
            {entry.instrumentIdentity?.sector && (
              <>
                <span className="text-border">·</span>
                <span>{entry.instrumentIdentity.sector}</span>
              </>
            )}
            {entry.timeHorizon && (
              <>
                <span className="text-border">·</span>
                <Clock className="h-3 w-3" />
                <span>{entry.timeHorizon}</span>
              </>
            )}
          </div>
        </div>

        {/* Pipeline progress — compact dots */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-1">
            {phases.filter((p) => p.key !== "overview").map((phase) => {
              const has = phaseHasData(entry, phase.key);
              return has ? (
                <CheckCircle2 key={phase.key} className={cn("h-3.5 w-3.5", phase.color)} />
              ) : (
                <Circle key={phase.key} className="h-3.5 w-3.5 text-muted-foreground/30" />
              );
            })}
          </div>
          <span className="text-[10px] text-muted-foreground">{completed}/{total} phases</span>
        </div>
      </div>

      {/* ── Phase tabs ────────────────────────────────── */}
      {hasAnalysis && (
        <>
          <div className="border-t border-border/50">
            <div className="flex overflow-x-auto px-2">
              {phases.map((phase) => {
                const has = phaseHasData(entry, phase.key);
                if (!has && phase.key !== "overview") return null;
                const Icon = phase.icon;
                const isActive = activePhase === phase.key;

                return (
                  <button
                    key={phase.key}
                    onClick={() => setActivePhase(phase.key)}
                    className={cn(
                      "relative flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs font-medium transition-colors",
                      isActive
                        ? cn(phase.color, "after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:rounded-full after:bg-current")
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {phase.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Tab content ──────────────────────────── */}
          <div className="border-t border-border/50 px-5 py-4">
            {activePhase === "overview" && <OverviewTab entry={entry} />}

            {activePhase === "technical" && entry.analystReports?.technical && (
              <AnalystTab report={entry.analystReports.technical}
                persona={{ label: "Technical", color: "text-blue-500", icon: BarChart3, desc: analystDescs.technical }} />
            )}
            {activePhase === "fundamental" && entry.analystReports?.fundamental && (
              <AnalystTab report={entry.analystReports.fundamental}
                persona={{ label: "Fundamental", color: "text-emerald-500", icon: DollarSign, desc: analystDescs.fundamental }} />
            )}
            {activePhase === "sentiment" && entry.analystReports?.sentiment && (
              <AnalystTab report={entry.analystReports.sentiment}
                persona={{ label: "Sentiment", color: "text-violet-500", icon: MessageCircle, desc: analystDescs.sentiment }} />
            )}
            {activePhase === "news" && entry.analystReports?.news && (
              <AnalystTab report={entry.analystReports.news}
                persona={{ label: "News", color: "text-amber-500", icon: Newspaper, desc: analystDescs.news }} />
            )}
            {activePhase === "debate" && <DebateTab entry={entry} />}
            {activePhase === "risk" && entry.riskAssessment && <RiskTab assessment={entry.riskAssessment} />}
            {activePhase === "lessons" && entry.pastLessonsUsed && <LessonsTab lessons={entry.pastLessonsUsed} />}
          </div>
        </>
      )}

      {/* No analysis fallback */}
      {!hasAnalysis && (
        <div className="border-t border-border/50 px-5 py-4">
          <p className="text-sm text-muted-foreground">
            {entry.rationale || "No multi-perspective analysis available for this proposal."}
          </p>
        </div>
      )}

      {/* ── Footer: proposal link ─────────────────────── */}
      <div className="flex items-center justify-between border-t border-border/50 bg-muted/10 px-5 py-2.5">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className={cn(
            "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
            entry.status === "PENDING" ? "bg-amber-500/15 text-amber-400"
              : entry.status === "APPROVED" ? "bg-emerald-500/15 text-emerald-400"
              : "bg-muted text-muted-foreground"
          )}>
            {entry.status}
          </span>
          <span>{entry.setupType}</span>
          {entry.confidence && <span>Confidence: {entry.confidence}</span>}
        </div>
        <Link
          href="/proposals"
          className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
        >
          View Proposal
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
    </Card>
  );
}

/* ── Page ────────────────────────────────────────────────── */

export default function AnalysisPage() {
  const { data, isLoading } = useProposals({ limit: 50 });
  const [filter, setFilter] = useState<"all" | "with-analysis">("with-analysis");

  const proposals = (data?.proposals ?? []) as unknown as AnalysisEntry[];

  const withAnalysis = proposals.filter(
    (p) => p.analystReports || p.bullCase || p.bearCase || p.riskAssessment
  );

  const analyses = filter === "with-analysis" ? withAnalysis : proposals;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Analysis</h1>
          <p className="mt-1 max-w-lg text-sm text-muted-foreground">
            Each candidate goes through four independent analyst perspectives,
            an adversarial debate, and a three-way risk panel before receiving a conviction rating.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-muted/50 p-0.5">
          {[
            { key: "with-analysis" as const, label: `Analyzed (${withAnalysis.length})` },
            { key: "all" as const, label: `All (${proposals.length})` },
          ].map((opt) => (
            <button
              key={opt.key}
              onClick={() => setFilter(opt.key)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                filter === opt.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={Brain}
          title="No analyses yet"
          description={
            filter === "with-analysis"
              ? "When the agent evaluates trade candidates, each goes through a 6-phase multi-perspective analysis. Switch to 'All' to see proposals without analysis."
              : "No proposals found. The agent creates proposals during the entry-window cron job."
          }
        />
      ) : (
        <div className="space-y-4">
          {analyses.map((entry) => (
            <AnalysisCard key={entry.proposalId} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}
