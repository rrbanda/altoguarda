"use client";

import { useState, useEffect, useCallback, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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
  Search,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Microscope,
  Sparkles,
  ArrowRight,
  Trash2,
  StopCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import { ModeBadge } from "@/components/shell/ModeBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import {
  useTriggerAnalysis,
  useCancelAnalysis,
  useAnalysisRuns,
  usePersistedAnalysisRuns,
  draftProposalFromRun,
  type AnalysisRun,
} from "@/lib/hooks/use-analysis";
import { useAnalysisStream } from "@/lib/hooks/use-analysis-stream";
import {
  runToAnalysisEntry,
  hasAnalysisContent,
  type AnalysisViewEntry,
} from "@/lib/analysis/run-to-entry";
import { convictionAllowsDraftPlan } from "@/lib/analysis/draft-plan-gate";
import { fetcher } from "@/lib/api/fetcher";
import type { TradingMode } from "@/types/trading";
import useSWR from "swr";

/* ================================================================
   Types
   ================================================================ */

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

/** View model for list/detail — backed by analysis_runs (OD-AN-03). */
type AnalysisEntry = AnalysisViewEntry;

/* ================================================================
   Pipeline Phase Definitions
   ================================================================ */

type PhaseKey = "technical" | "fundamental" | "sentiment" | "news" | "debate" | "risk" | "lessons";

interface PhaseConfig {
  key: PhaseKey;
  label: string;
  shortLabel: string;
  icon: typeof Brain;
  color: string;
  bgColor: string;
  borderColor: string;
  description: string;
}

const PHASES: PhaseConfig[] = [
  {
    key: "technical",
    label: "Technical Analyst",
    shortLabel: "Technical",
    icon: BarChart3,
    color: "text-blue-500",
    bgColor: "bg-blue-500",
    borderColor: "border-blue-500/30",
    description: "Charts, trend structure, volume, relative strength",
  },
  {
    key: "fundamental",
    label: "Fundamental Analyst",
    shortLabel: "Fundamental",
    icon: DollarSign,
    color: "text-emerald-500",
    bgColor: "bg-emerald-500",
    borderColor: "border-emerald-500/30",
    description: "Earnings, revenue, margins, valuation multiples",
  },
  {
    key: "sentiment",
    label: "Sentiment Analyst",
    shortLabel: "Sentiment",
    icon: MessageCircle,
    color: "text-violet-500",
    bgColor: "bg-violet-500",
    borderColor: "border-violet-500/30",
    description: "Options flow, put/call ratio, short interest",
  },
  {
    key: "news",
    label: "News Analyst",
    shortLabel: "News",
    icon: Newspaper,
    color: "text-amber-500",
    bgColor: "bg-amber-500",
    borderColor: "border-amber-500/30",
    description: "SEC filings, catalysts, sector trends",
  },
  {
    key: "debate",
    label: "Bull/Bear Debate",
    shortLabel: "Debate",
    icon: Scale,
    color: "text-rose-500",
    bgColor: "bg-rose-500",
    borderColor: "border-rose-500/30",
    description: "2-round adversarial debate + synthesis",
  },
  {
    key: "risk",
    label: "Risk Panel",
    shortLabel: "Risk",
    icon: Shield,
    color: "text-orange-500",
    bgColor: "bg-orange-500",
    borderColor: "border-orange-500/30",
    description: "3-way risk assessment (Aggressive, Conservative, Neutral)",
  },
  {
    key: "lessons",
    label: "Past Lessons",
    shortLabel: "Lessons",
    icon: Lightbulb,
    color: "text-yellow-500",
    bgColor: "bg-yellow-500",
    borderColor: "border-yellow-500/30",
    description: "Recalled past trades informing this decision",
  },
];

/* ================================================================
   Conviction Theming
   ================================================================ */

interface ConvictionTheme {
  label: string;
  bg: string;
  text: string;
  ring: string;
  gradient: string;
  glow: string;
}

const CONVICTION_THEMES: Record<string, ConvictionTheme> = {
  STRONG_BUY: {
    label: "Strong Buy",
    bg: "bg-emerald-500/10",
    text: "text-emerald-500",
    ring: "ring-emerald-500/30",
    gradient: "from-emerald-500/8 via-emerald-500/3 to-transparent",
    glow: "shadow-[0_0_30px_rgba(16,185,129,0.12)]",
  },
  BUY: {
    label: "Buy",
    bg: "bg-emerald-400/10",
    text: "text-emerald-400",
    ring: "ring-emerald-400/30",
    gradient: "from-emerald-400/6 via-emerald-400/2 to-transparent",
    glow: "shadow-[0_0_24px_rgba(52,211,153,0.1)]",
  },
  HOLD: {
    label: "Hold",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    ring: "ring-amber-400/30",
    gradient: "from-amber-500/6 via-amber-500/2 to-transparent",
    glow: "shadow-[0_0_24px_rgba(245,158,11,0.1)]",
  },
  UNDERWEIGHT: {
    label: "Underweight",
    bg: "bg-orange-500/10",
    text: "text-orange-400",
    ring: "ring-orange-400/30",
    gradient: "from-orange-500/6 via-orange-500/2 to-transparent",
    glow: "shadow-[0_0_24px_rgba(249,115,22,0.1)]",
  },
  SELL: {
    label: "Sell",
    bg: "bg-red-500/10",
    text: "text-red-500",
    ring: "ring-red-500/30",
    gradient: "from-red-500/8 via-red-500/3 to-transparent",
    glow: "shadow-[0_0_30px_rgba(239,68,68,0.12)]",
  },
  REVIEW: {
    label: "Review",
    bg: "bg-slate-500/10",
    text: "text-slate-400",
    ring: "ring-slate-400/30",
    gradient: "from-slate-500/6 via-slate-500/2 to-transparent",
    glow: "",
  },
};

const DEFAULT_CONVICTION: ConvictionTheme = {
  label: "Pending",
  bg: "bg-muted",
  text: "text-muted-foreground",
  ring: "ring-border",
  gradient: "from-muted/30 to-transparent",
  glow: "",
};

function getConviction(rating?: string): ConvictionTheme {
  if (!rating) return DEFAULT_CONVICTION;
  return CONVICTION_THEMES[rating.toUpperCase()] ?? DEFAULT_CONVICTION;
}

function formatRatingWordmark(rating?: string): string {
  if (!rating) return "PENDING";
  return rating.replace(/_/g, " ");
}

function trimEphemeralLine(text: string, maxLen = 280): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen - 1)}…`;
}

const DRAFT_PLAN_BUTTON_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-[var(--shadow-sm)] transition-colors hover:bg-muted/60 disabled:opacity-50 disabled:cursor-not-allowed";

/* ================================================================
   Helpers
   ================================================================ */

function phaseHasData(entry: AnalysisEntry, key: PhaseKey): boolean {
  switch (key) {
    case "technical": return !!entry.analystReports?.technical;
    case "fundamental": return !!entry.analystReports?.fundamental;
    case "sentiment": return !!entry.analystReports?.sentiment;
    case "news": return !!entry.analystReports?.news;
    case "debate": return !!(entry.bullCase || entry.bearCase || entry.debateSummary);
    case "risk": return !!entry.riskAssessment;
    case "lessons": return !!(entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0);
  }
}

function completedPhaseCount(entry: AnalysisEntry): number {
  return PHASES.filter((p) => phaseHasData(entry, p.key)).length;
}

function hasAnyAnalysis(entry: AnalysisEntry): boolean {
  return hasAnalysisContent(entry) || completedPhaseCount(entry) > 0;
}

function phaseMetric(entry: AnalysisEntry, key: PhaseKey): string {
  switch (key) {
    case "technical": return entry.analystReports?.technical?.score ?? "";
    case "fundamental": return entry.analystReports?.fundamental?.score ?? "";
    case "sentiment": return entry.analystReports?.sentiment?.score ?? "";
    case "news": return entry.analystReports?.news?.score ?? "";
    case "debate": return entry.bullCase && entry.bearCase ? "2 rounds" : "";
    case "risk": {
      const ra = entry.riskAssessment;
      if (!ra) return "";
      const count = [ra.aggressive, ra.conservative, ra.neutral].filter(Boolean).length;
      return `${count}/3`;
    }
    case "lessons": return entry.pastLessonsUsed ? `${entry.pastLessonsUsed.length}` : "";
  }
}

function rewardToRisk(entry: AnalysisEntry): string | null {
  if (!entry.targetPrice || !entry.entryPrice || !entry.stopPrice) return null;
  const risk = entry.entryPrice - entry.stopPrice;
  if (risk <= 0) return null;
  return ((entry.targetPrice - entry.entryPrice) / risk).toFixed(1);
}

/* ================================================================
   Command Bar
   ================================================================ */

function AnalysisCommandBar({
  proposals,
  runningSymbol,
  onTrigger,
  onCancel,
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
  onCancel?: () => void;
}) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Recent analyses from localStorage — read once via lazy init
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem("analysis_recent");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Build autocomplete suggestions from proposals data
  const suggestions = useMemo(() => {
    if (!input.trim()) return [];
    const q = input.toUpperCase();
    const seen = new Set<string>();
    return proposals
      .filter((p) => {
        const match =
          p.symbol.includes(q) ||
          (p.companyName && p.companyName.toUpperCase().includes(q)) ||
          (p.instrumentIdentity?.sector && p.instrumentIdentity.sector.toUpperCase().includes(q));
        if (!match || seen.has(p.symbol)) return false;
        seen.add(p.symbol);
        return true;
      })
      .slice(0, 5)
      .map((p) => ({
        symbol: p.symbol,
        name: p.companyName ?? p.instrumentIdentity?.companyName ?? "",
        sector: p.instrumentIdentity?.sector ?? "",
      }));
  }, [input, proposals]);

  function handleSubmit() {
    const symbol = input.trim().toUpperCase();
    if (!symbol) return;
    onTrigger(symbol);
    setInput("");
    setShowSuggestions(false);
    // Save to recents
    const updated = [symbol, ...recentSymbols.filter((s) => s !== symbol)].slice(0, 5);
    setRecentSymbols(updated);
    try { localStorage.setItem("analysis_recent", JSON.stringify(updated)); } catch { /* ignore */ }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (suggestions.length > 0 && showSuggestions) {
        setInput(suggestions[0].symbol);
        setShowSuggestions(false);
      } else {
        handleSubmit();
      }
    }
    if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  }

  const isRunning = !!runningSymbol;

  return (
    <div className="relative">
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border px-3 py-2 transition-all duration-300",
          isRunning
            ? "border-accent/50 animate-soft-pulse bg-accent/5"
            : "border-border bg-card hover:border-border/80 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20"
        )}
      >
        {isRunning ? (
          <Loader2 className="h-4 w-4 text-accent animate-spin shrink-0" />
        ) : (
          <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        )}
        <input
          ref={inputRef}
          type="text"
          value={isRunning ? `Analyzing ${runningSymbol}...` : input}
          onChange={(e) => {
            setInput(e.target.value);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          onKeyDown={handleKeyDown}
          disabled={isRunning}
          placeholder="Enter ticker..."
          className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none disabled:opacity-60"
        />
        {isRunning && onCancel ? (
          <button
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-500 transition-all hover:bg-red-500/20 tap-scale"
          >
            <StopCircle className="h-3 w-3" />
            Stop
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={isRunning || !input.trim()}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-semibold transition-all tap-scale",
              isRunning || !input.trim()
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-accent text-accent-foreground hover:brightness-110 shadow-[var(--shadow-sm)]"
            )}
          >
            Analyze
          </button>
        )}
      </div>

      {/* Autocomplete dropdown */}
      {showSuggestions && suggestions.length > 0 && !isRunning && (
        <div className="absolute z-20 mt-1 w-full rounded-xl border border-border bg-card shadow-[var(--shadow-lg)] overflow-hidden">
          {suggestions.map((s) => (
            <button
              key={s.symbol}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setInput(s.symbol);
                setShowSuggestions(false);
                setTimeout(() => handleSubmit(), 0);
              }}
              className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
            >
              <span className="font-bold text-foreground">{s.symbol}</span>
              <span className="text-muted-foreground truncate">{s.name}</span>
              {s.sector && (
                <span className="ml-auto text-[10px] text-muted-foreground bg-muted/60 rounded px-1.5 py-0.5">
                  {s.sector}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Recent chips */}
      {!isRunning && recentSymbols.length > 0 && !input && (
        <div className="mt-2 flex items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground">Recent:</span>
          {recentSymbols.map((s) => (
            <button
              key={s}
              onClick={() => { setInput(s); onTrigger(s); }}
              className="rounded-md bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground tap-scale"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Running phase indicator */}
      {isRunning && (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-accent">
          <Sparkles className="h-3 w-3" />
          <span>AI committee is deliberating...</span>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   Analysis List Item (Left Panel Card)
   ================================================================ */

function AnalysisListItem({
  entry,
  isActive,
  onClick,
}: {
  entry: AnalysisEntry;
  isActive: boolean;
  onClick: () => void;
}) {
  const conviction = getConviction(entry.convictionRating);
  const completed = completedPhaseCount(entry);
  const rr = rewardToRisk(entry);
  const hasData = hasAnyAnalysis(entry);
  const runStatus = entry.runStatus?.toUpperCase() ?? "";
  const needsReview =
    entry.convictionRating?.toUpperCase() === "REVIEW" || runStatus === "REVIEW";
  const failed = runStatus === "FAILED";

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-xl border p-3.5 transition-all duration-200 tap-scale",
        isActive
          ? "border-accent/40 bg-accent/5 ring-1 ring-accent/20"
          : "border-border bg-card hover:border-border/80 hover:shadow-[var(--shadow-sm)]",
        !hasData && !failed && "opacity-60",
        failed && "border-loss/30 bg-loss/5"
      )}
    >
      {/* Row 1: Symbol + Conviction + run status */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-bold text-foreground">{entry.symbol}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {failed && (
            <span className="inline-flex rounded-full bg-loss/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-loss ring-1 ring-loss/25">
              Failed
            </span>
          )}
          {!failed && needsReview && (
            <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground/80 ring-1 ring-border">
              Review
            </span>
          )}
          {!failed && runStatus === "RUNNING" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-bold text-accent ring-1 ring-accent/25">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              Running
            </span>
          )}
          {conviction.label !== "Pending" && !needsReview && !failed && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1",
                conviction.bg,
                conviction.text,
                conviction.ring
              )}
            >
              {conviction.label}
            </span>
          )}
        </div>
      </div>

      {failed && entry.errorMessage && (
        <p className="mt-1.5 text-[11px] leading-snug text-loss/90 line-clamp-2">
          {entry.errorMessage}
        </p>
      )}

      {/* Row 2: Company, sector, freshness */}
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        {entry.companyName && <span className="truncate max-w-[120px]">{entry.companyName}</span>}
        {entry.instrumentIdentity?.sector && (
          <>
            <span className="text-border">·</span>
            <span>{entry.instrumentIdentity.sector}</span>
          </>
        )}
        <span className="ml-auto shrink-0">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
        </span>
      </div>

      {/* Row 3: Setup + R:R + Pipeline dots */}
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="rounded bg-muted/60 px-1.5 py-0.5 font-medium text-muted-foreground">
            {entry.setupType}
          </span>
          {rr && (
            <span className="text-muted-foreground">
              R:R <span className="font-semibold text-foreground">{rr}:1</span>
            </span>
          )}
        </div>
        {/* Pipeline dots */}
        <div className="flex items-center gap-0.5">
          {PHASES.map((phase) => {
            const has = phaseHasData(entry, phase.key);
            return (
              <div
                key={phase.key}
                className={cn(
                  "h-2 w-2 rounded-full transition-colors",
                  has ? phase.bgColor : "bg-muted-foreground/20"
                )}
                title={`${phase.shortLabel}: ${has ? "Complete" : "No data"}`}
              />
            );
          })}
          <span className="ml-1 text-[10px] tabular-nums text-muted-foreground">
            {completed}/{PHASES.length}
          </span>
        </div>
      </div>
    </button>
  );
}

/* ================================================================
   Context strip + actions
   ================================================================ */

function AnalysisContextStrip({
  entry,
  fromDiscover,
}: {
  entry: AnalysisEntry;
  fromDiscover: boolean;
}) {
  const sector = entry.instrumentIdentity?.sector;
  const hasLevels =
    entry.entryPrice > 0 || entry.stopPrice > 0 || entry.targetPrice > 0;

  return (
    <div className="rounded-xl border border-border/50 bg-muted/25 px-4 py-2.5 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-bold text-foreground">{entry.symbol}</span>
        {entry.companyName && (
          <>
            <span className="text-border/80">·</span>
            <span className="text-foreground/80">{entry.companyName}</span>
          </>
        )}
        {sector && (
          <>
            <span className="text-border/80">·</span>
            <span>{sector}</span>
          </>
        )}
        {entry.setupType && (
          <>
            <span className="text-border/80">·</span>
            <span>
              Setup <span className="font-medium text-foreground/80">{entry.setupType}</span>
            </span>
          </>
        )}
        {hasLevels && (
          <>
            <span className="text-border/80">·</span>
            <span className="tabular-nums">
              Plan{" "}
              <span className="text-foreground/80">
                {formatCurrency(entry.entryPrice)} / {formatCurrency(entry.stopPrice)} /{" "}
                {formatCurrency(entry.targetPrice)}
              </span>
            </span>
          </>
        )}
        <span className="hidden sm:inline text-border/80">·</span>
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
            fromDiscover ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"
          )}
        >
          {fromDiscover ? "From Discover" : "Manual"}
        </span>
      </div>
    </div>
  );
}

function AnalysisActionsRow({
  entry,
  onRerun,
  onDraft,
  onDelete,
  rerunDisabled,
  drafting,
  serverTradingMode,
}: {
  entry: AnalysisEntry;
  onRerun: () => void;
  onDraft: () => void | Promise<void>;
  onDelete: () => void;
  rerunDisabled?: boolean;
  drafting?: boolean;
  serverTradingMode: TradingMode;
}) {
  const allowsDraft = convictionAllowsDraftPlan(entry.convictionRating);
  const showDraft = allowsDraft && !entry.proposalId;
  const showPaperMuted =
    serverTradingMode === "PAPER" &&
    !!entry.convictionRating &&
    !allowsDraft &&
    !entry.proposalId;
  const showLiveBlocked =
    serverTradingMode === "LIVE" && !allowsDraft && !entry.proposalId;
  const discoverHref = `/discover?symbol=${encodeURIComponent(entry.symbol)}`;
  const blockedLabel = entry.convictionRating
    ? formatRatingWordmark(entry.convictionRating)
    : "pending or incomplete";

  return (
    <div className="rounded-xl border border-border/50 bg-card/50 px-4 py-4 space-y-3 animate-fade-up">
      <div className="flex flex-wrap items-center gap-2">
        {showDraft && (
          <button
            type="button"
            disabled={drafting}
            onClick={() => void onDraft()}
            className={DRAFT_PLAN_BUTTON_CLASS}
          >
            {drafting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            )}
            Draft plan
          </button>
        )}
        {showPaperMuted && (
          <span
            className="inline-flex items-center gap-2 rounded-lg border border-dashed border-border px-4 py-2 text-sm text-muted-foreground"
            title="Draft plan is available when conviction is Buy or Strong Buy"
          >
            Draft plan unavailable for {formatRatingWordmark(entry.convictionRating)}
          </span>
        )}
        {showLiveBlocked && (
          <span
            className="inline-flex max-w-xl flex-col gap-1 rounded-lg border border-live-mode/30 bg-live-mode/5 px-4 py-2.5 text-sm text-muted-foreground"
            role="status"
          >
            <span className="font-medium text-foreground/90">
              Draft plan blocked in LIVE mode
            </span>
            <span className="text-[12px] leading-relaxed">
              Conviction is {blockedLabel}. Only BUY or STRONG_BUY may draft a plan; HOLD,
              UNDERWEIGHT, SELL, and REVIEW cannot create proposals.
            </span>
          </span>
        )}
        {entry.proposalId && (
          <span className="text-sm text-muted-foreground">Proposal already linked</span>
        )}
        <button
          type="button"
          onClick={onRerun}
          disabled={rerunDisabled}
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-transparent px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/40 disabled:opacity-50"
        >
          <Brain className="h-4 w-4 text-muted-foreground" />
          Re-run
        </button>
        <Link
          href={discoverHref}
          className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-accent"
        >
          Open Discover
        </Link>
        {entry.status !== "APPROVED" && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-loss/10 hover:text-loss"
          >
            <Trash2 className="h-4 w-4" />
            Delete run
          </button>
        )}
      </div>
      {showDraft && (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Creates a proposal for your approval. Does not send an order.
        </p>
      )}
    </div>
  );
}

/* ================================================================
   Verdict Hero (Top of Detail Panel)
   ================================================================ */

function VerdictHero({ entry }: { entry: AnalysisEntry }) {
  const conviction = getConviction(entry.convictionRating);
  const rr = rewardToRisk(entry);
  const thesis =
    entry.debateSummary?.replace(/^["']|["']$/g, "") ||
    entry.rationale?.replace(/^["']|["']$/g, "");
  const wordmark = formatRatingWordmark(entry.convictionRating);
  const sector = entry.instrumentIdentity?.sector ?? entry.instrumentIdentity?.industry;

  return (
    <div
      className={cn(
        "rounded-2xl border border-border/60 bg-card/30 p-6 md:p-8 bg-gradient-to-br transition-all duration-300 animate-fade-up",
        conviction.gradient
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <p
            className={cn(
              "text-4xl md:text-6xl font-black uppercase tracking-tight leading-none animate-fade-up",
              conviction.text
            )}
          >
            {wordmark}
          </p>
          {(entry.companyName || sector) && (
            <p className="text-sm text-muted-foreground">
              {entry.companyName && (
                <span className="font-medium text-foreground/80">{entry.companyName}</span>
              )}
              {entry.companyName && sector && <span className="text-border"> · </span>}
              {sector && <span>{sector}</span>}
              {entry.timeHorizon && (
                <>
                  <span className="text-border"> · </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {entry.timeHorizon}
                  </span>
                </>
              )}
            </p>
          )}
          {thesis ? (
            <p className="max-w-2xl text-base md:text-lg leading-relaxed text-foreground/90">
              {thesis}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Committee narrative will appear here when analysis completes.
            </p>
          )}

          <div className="pt-1 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
              <span className="text-muted-foreground">
                Entry{" "}
                <span className="text-xl font-semibold tabular-nums text-foreground">
                  {formatCurrency(entry.entryPrice)}
                </span>
              </span>
              <span className="text-muted-foreground">
                Stop{" "}
                <span className="text-xl font-semibold tabular-nums text-loss">
                  {formatCurrency(entry.stopPrice)}
                </span>
              </span>
              <span className="text-muted-foreground">
                Target{" "}
                <span className="text-xl font-semibold tabular-nums text-foreground">
                  {formatCurrency(entry.targetPrice)}
                </span>
              </span>
              {rr && (
                <span className="text-muted-foreground">
                  R:R{" "}
                  <span className="text-lg font-semibold tabular-nums text-foreground">
                    {rr}:1
                  </span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Suggested levels — not risk-checked
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right shrink-0">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
          {entry.confidence && (
            <span className="text-[11px] text-muted-foreground">
              {entry.confidence} confidence
            </span>
          )}
        </div>
      </div>

      {entry.instrumentIdentity && (
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border/40 pt-4">
          {entry.instrumentIdentity.exchange && (
            <span className="rounded-md bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {entry.instrumentIdentity.exchange}
            </span>
          )}
          {entry.instrumentIdentity.marketCap != null && entry.instrumentIdentity.marketCap > 0 && (
            <span className="rounded-md bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              Mkt Cap: ${(entry.instrumentIdentity.marketCap / 1e9).toFixed(1)}B
            </span>
          )}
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
      )}
    </div>
  );
}

/* ================================================================
   Pipeline Journey (Interactive Stepper)
   ================================================================ */

function PipelineJourney({
  entry,
  activePhase,
  onSelectPhase,
  runningPhaseIndex,
}: {
  entry: AnalysisEntry;
  activePhase: PhaseKey | null;
  onSelectPhase: (key: PhaseKey) => void;
  runningPhaseIndex?: number;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5 mb-4">
        <Brain className="h-3.5 w-3.5 text-accent" />
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Analysis Pipeline
        </span>
        <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
          {completedPhaseCount(entry)}/{PHASES.length} complete
        </span>
      </div>

      <div className="flex items-start justify-between gap-1">
        {PHASES.map((phase, i) => {
          const has = phaseHasData(entry, phase.key);
          const isActive = activePhase === phase.key;
          const isRunning = runningPhaseIndex === i;
          const metric = phaseMetric(entry, phase.key);
          const Icon = phase.icon;

          return (
            <div key={phase.key} className="flex flex-1 flex-col items-center gap-1.5">
              {/* Node + connector */}
              <div className="flex w-full items-center">
                {/* Connector left */}
                {i > 0 && (
                  <div className="flex-1 h-[2px] relative">
                    <div className="absolute inset-0 bg-border/50 rounded-full" />
                    {phaseHasData(entry, PHASES[i - 1].key) && has && (
                      <div
                        className="absolute inset-0 rounded-full progress-gradient-accent animate-progress"
                      />
                    )}
                  </div>
                )}

                {/* Node circle */}
                <button
                  onClick={() => has && onSelectPhase(phase.key)}
                  disabled={!has}
                  className={cn(
                    "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-300",
                    has
                      ? cn(
                          "border-current cursor-pointer hover:scale-110",
                          phase.color,
                          isActive && "ring-4 ring-current/20 scale-110"
                        )
                      : isRunning
                        ? "border-accent/50 animate-soft-pulse"
                        : "border-border/50 cursor-default",
                    "focus-visible:outline-none glow-ring-accent"
                  )}
                  title={`${phase.label}: ${has ? "Click to view" : "No data"}`}
                >
                  {has ? (
                    <Icon className={cn("h-4 w-4", phase.color)} />
                  ) : isRunning ? (
                    <Loader2 className="h-4 w-4 text-accent animate-spin" />
                  ) : (
                    <Circle className="h-4 w-4 text-muted-foreground/30" />
                  )}
                </button>

                {/* Connector right */}
                {i < PHASES.length - 1 && (
                  <div className="flex-1 h-[2px] relative">
                    <div className="absolute inset-0 bg-border/50 rounded-full" />
                    {has && phaseHasData(entry, PHASES[i + 1].key) && (
                      <div className="absolute inset-0 rounded-full progress-gradient-accent animate-progress" />
                    )}
                  </div>
                )}
              </div>

              {/* Label + metric */}
              <div className="text-center min-w-0">
                <div
                  className={cn(
                    "text-[10px] font-medium truncate",
                    has ? (isActive ? phase.color : "text-foreground") : "text-muted-foreground/50"
                  )}
                >
                  {phase.shortLabel}
                </div>
                {metric && (
                  <div className={cn("text-[10px] tabular-nums font-semibold", phase.color)}>
                    {metric}
                  </div>
                )}
                {isRunning && (
                  <div className="text-[9px] text-accent animate-soft-pulse">
                    Analyzing...
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ================================================================
   Phase Detail Panels (One at a Time)
   ================================================================ */

function AnalystPhaseDetail({ report, phase }: { report: AnalystReport; phase: PhaseConfig }) {
  const Icon = phase.icon;
  return (
    <div className="space-y-4 animate-fade-up">
      {/* Persona header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn("rounded-lg p-2", phase.bgColor + "/10")}>
            <Icon className={cn("h-5 w-5", phase.color)} />
          </div>
          <div>
            <h3 className={cn("text-sm font-bold", phase.color)}>{phase.label}</h3>
            <p className="text-[11px] text-muted-foreground">{phase.description}</p>
          </div>
        </div>
        {report.score && (
          <span
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-bold",
              phase.bgColor + "/10",
              phase.color
            )}
          >
            {report.score}
          </span>
        )}
      </div>

      {/* Summary */}
      <p className="text-sm leading-relaxed text-foreground/80">{report.summary}</p>

      {/* Signals */}
      {report.signals && report.signals.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {report.signals.map((s, i) => (
            <span
              key={i}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                phase.borderColor,
                phase.color
              )}
            >
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DebatePhaseDetail({ entry }: { entry: AnalysisEntry }) {
  return (
    <div className="space-y-5 animate-fade-up">
      {/* Persona header */}
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-rose-500/10 p-2">
          <Scale className="h-5 w-5 text-rose-500" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-rose-500">Bull/Bear Adversarial Debate</h3>
          <p className="text-[11px] text-muted-foreground">2-round debate + Research Manager synthesis</p>
        </div>
      </div>

      {/* Two-column bull/bear */}
      {(entry.bullCase || entry.bearCase) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {entry.bullCase && (
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                  Bull Case
                </h4>
              </div>
              <p className="text-sm leading-relaxed text-foreground/80">{entry.bullCase}</p>
            </div>
          )}
          {entry.bearCase && (
            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-red-500" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-red-500">
                  Bear Case
                </h4>
              </div>
              <p className="text-sm leading-relaxed text-foreground/80">{entry.bearCase}</p>
            </div>
          )}
        </div>
      )}

      {/* Research synthesis */}
      {entry.debateSummary && (
        <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-foreground/70" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Research Manager Synthesis
            </h4>
          </div>
          <p className="text-sm leading-relaxed text-foreground/80">{entry.debateSummary}</p>
        </div>
      )}
    </div>
  );
}

function RiskPhaseDetail({ assessment }: { assessment: RiskAssessment }) {
  const perspectives = [
    { key: "aggressive", data: assessment.aggressive, icon: Flame, color: "text-orange-500", bgColor: "bg-orange-500/10", borderColor: "border-orange-500/20", label: "Aggressive" },
    { key: "conservative", data: assessment.conservative, icon: Shield, color: "text-blue-500", bgColor: "bg-blue-500/10", borderColor: "border-blue-500/20", label: "Conservative" },
    { key: "neutral", data: assessment.neutral, icon: Scale, color: "text-violet-500", bgColor: "bg-violet-500/10", borderColor: "border-violet-500/20", label: "Neutral" },
  ].filter((p) => p.data);

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Persona header */}
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-orange-500/10 p-2">
          <Shield className="h-5 w-5 text-orange-500" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-orange-500">3-Way Risk Assessment Panel</h3>
          <p className="text-[11px] text-muted-foreground">Aggressive, Conservative, and Neutral perspectives</p>
        </div>
      </div>

      {/* Risk perspectives — equal columns */}
      <div className="grid gap-3 sm:grid-cols-3 sm:items-stretch">
        {perspectives.map(({ key, data, icon: Icon, color, bgColor, borderColor, label }) => (
          <div
            key={key}
            className={cn(
              "flex min-h-[140px] flex-col rounded-xl border p-4 space-y-2.5",
              borderColor,
              bgColor
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Icon className={cn("h-4 w-4 shrink-0", color)} />
                <span className={cn("text-xs font-bold uppercase tracking-wide", color)}>
                  {label}
                </span>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase max-w-[48%] text-right leading-tight",
                  data!.recommendation?.toLowerCase().includes("proceed") || data!.recommendation?.toLowerCase().includes("buy")
                    ? "bg-emerald-500/20 text-emerald-500"
                    : data!.recommendation?.toLowerCase().includes("pass") || data!.recommendation?.toLowerCase().includes("reject")
                      ? "bg-red-500/20 text-red-500"
                      : "bg-amber-500/20 text-amber-500"
                )}
              >
                {data!.recommendation}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-foreground/80 flex-1">{data!.reasoning}</p>
            {data!.perspective && (
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {data!.perspective}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Consensus */}
      {assessment.consensus && (
        <div className="rounded-lg border border-border/50 bg-muted/30 px-4 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Consensus:
          </span>
          <p className="mt-1 text-sm text-foreground/80">{assessment.consensus}</p>
        </div>
      )}
    </div>
  );
}

function LessonsPhaseDetail({ lessons }: { lessons: PastLesson[] }) {
  return (
    <div className="space-y-4 animate-fade-up">
      {/* Persona header */}
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-yellow-500/10 p-2">
          <Lightbulb className="h-5 w-5 text-yellow-500" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-yellow-500">Past Lessons Recalled</h3>
          <p className="text-[11px] text-muted-foreground">
            Historical trades the AI recalled to inform this analysis
          </p>
        </div>
      </div>

      <div className="space-y-2 stagger-children">
        {lessons.map((lesson, i) => {
          const rMult = Number(lesson.rMultiple) || 0;
          return (
            <div key={i} className="rounded-lg border border-border/50 bg-muted/20 px-4 py-3 space-y-1.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-foreground">{lesson.symbol}</span>
                <span className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {lesson.setupType}
                </span>
                <span
                  className={cn(
                    "font-mono font-bold",
                    rMult >= 0 ? "text-emerald-500" : "text-red-500"
                  )}
                >
                  {rMult >= 0 ? "+" : ""}{rMult.toFixed(1)}R
                </span>
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                    lesson.thesisOutcome === "CONFIRMED"
                      ? "bg-emerald-500/15 text-emerald-500"
                      : lesson.thesisOutcome === "INVALIDATED"
                        ? "bg-red-500/15 text-red-500"
                        : "bg-amber-500/15 text-amber-500"
                  )}
                >
                  {lesson.thesisOutcome}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-foreground/70">{lesson.lesson}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PhaseDetail({
  entry,
  phase,
}: {
  entry: AnalysisEntry;
  phase: PhaseKey;
}) {
  const config = PHASES.find((p) => p.key === phase);
  if (!config) return null;

  switch (phase) {
    case "technical":
      return entry.analystReports?.technical ? (
        <AnalystPhaseDetail report={entry.analystReports.technical} phase={config} />
      ) : null;
    case "fundamental":
      return entry.analystReports?.fundamental ? (
        <AnalystPhaseDetail report={entry.analystReports.fundamental} phase={config} />
      ) : null;
    case "sentiment":
      return entry.analystReports?.sentiment ? (
        <AnalystPhaseDetail report={entry.analystReports.sentiment} phase={config} />
      ) : null;
    case "news":
      return entry.analystReports?.news ? (
        <AnalystPhaseDetail report={entry.analystReports.news} phase={config} />
      ) : null;
    case "debate":
      return <DebatePhaseDetail entry={entry} />;
    case "risk":
      return entry.riskAssessment ? (
        <RiskPhaseDetail assessment={entry.riskAssessment} />
      ) : null;
    case "lessons":
      return entry.pastLessonsUsed && entry.pastLessonsUsed.length > 0 ? (
        <LessonsPhaseDetail lessons={entry.pastLessonsUsed} />
      ) : null;
  }
}

/* ================================================================
   Live Analysis Experience (Watching Agent Work)
   ================================================================ */

/**
 * The 6 pipeline phases shown during live analysis.
 * "Past Lessons" is NOT a live phase — lessons are fetched before
 * the analysis starts and injected into the prompt automatically.
 */
const LIVE_PHASES = PHASES.filter((p) => p.key !== "lessons");

/* ── Analyst Persona SVG Avatars ─────────────────────────── */

function PersonaAvatar({
  phaseKey,
  status,
  size = 40,
}: {
  phaseKey: string;
  status: "pending" | "active" | "complete";
  size?: number;
}) {
  const isActive = status === "active";
  const isComplete = status === "complete";
  const isPending = status === "pending";

  const animClass = isActive ? "animate-persona-working" : "";
  const opacity = isPending ? 0.25 : 1;

  // Each persona has a unique SVG silhouette
  switch (phaseKey) {
    case "technical":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Analyst with chart */}
          <circle cx="20" cy="12" r="6" fill="currentColor" className="text-blue-500" />
          <rect x="12" y="20" width="16" height="12" rx="3" fill="currentColor" className="text-blue-500" />
          {/* Glasses */}
          <circle cx="17" cy="11" r="2.5" fill="none" stroke="currentColor" strokeWidth="0.8" className="text-blue-300" />
          <circle cx="23" cy="11" r="2.5" fill="none" stroke="currentColor" strokeWidth="0.8" className="text-blue-300" />
          <line x1="19.5" y1="11" x2="20.5" y2="11" stroke="currentColor" strokeWidth="0.6" className="text-blue-300" />
          {/* Mini chart */}
          <polyline
            points="3,36 8,30 13,33 18,28 23,32 28,26 33,29 38,24"
            fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
            className={cn("text-blue-400", isActive && "animate-chart-draw")}
          />
          {isComplete && <circle cx="34" cy="6" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,6 33.5,7.5 36,4.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    case "fundamental":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Suited analyst */}
          <circle cx="20" cy="11" r="6" fill="currentColor" className="text-emerald-500" />
          <path d="M12 20 C12 20 14 18 20 18 C26 18 28 20 28 20 L28 32 L12 32 Z" fill="currentColor" className="text-emerald-500" />
          {/* Tie */}
          <polygon points="19,18 21,18 20.5,24 19.5,24" fill="currentColor" className="text-emerald-300" />
          {/* Dollar sign */}
          <text x="6" y="38" fontSize="10" fontWeight="bold" fill="currentColor" className={cn("text-emerald-400", isActive && "animate-pulse")}>$</text>
          {/* Spreadsheet lines */}
          <line x1="30" y1="24" x2="38" y2="24" stroke="currentColor" strokeWidth="1" className="text-emerald-300/60" />
          <line x1="30" y1="28" x2="36" y2="28" stroke="currentColor" strokeWidth="1" className="text-emerald-300/60" />
          <line x1="30" y1="32" x2="37" y2="32" stroke="currentColor" strokeWidth="1" className="text-emerald-300/60" />
          {isComplete && <circle cx="34" cy="6" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,6 33.5,7.5 36,4.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    case "sentiment":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Analyst with pulse */}
          <circle cx="20" cy="12" r="6" fill="currentColor" className="text-violet-500" />
          <rect x="12" y="20" width="16" height="12" rx="3" fill="currentColor" className="text-violet-500" />
          {/* Headphones */}
          <path d="M12 12 C12 6 28 6 28 12" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-violet-300" />
          <rect x="10" y="10" width="3" height="5" rx="1" fill="currentColor" className="text-violet-300" />
          <rect x="27" y="10" width="3" height="5" rx="1" fill="currentColor" className="text-violet-300" />
          {/* Pulse wave */}
          <polyline
            points="2,36 7,36 9,30 11,38 13,36 18,36 20,32 22,38 24,36 29,36 31,33 33,37 35,36 38,36"
            fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"
            className={cn("text-violet-400", isActive && "animate-pulse-wave")}
          />
          {isComplete && <circle cx="34" cy="6" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,6 33.5,7.5 36,4.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    case "news":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Reporter with mic */}
          <circle cx="20" cy="11" r="6" fill="currentColor" className="text-amber-500" />
          <rect x="12" y="19" width="16" height="12" rx="3" fill="currentColor" className="text-amber-500" />
          {/* Microphone */}
          <rect x="28" y="16" width="3" height="8" rx="1.5" fill="currentColor" className="text-amber-300" />
          <line x1="29.5" y1="24" x2="29.5" y2="28" stroke="currentColor" strokeWidth="1" className="text-amber-300" />
          {/* Headline ticker */}
          <rect x="2" y="34" width="36" height="4" rx="1" fill="currentColor" className="text-amber-500/20" />
          <rect
            x="4" y="35" width="12" height="2" rx="0.5"
            fill="currentColor"
            className={cn("text-amber-400", isActive && "animate-ticker-scroll")}
          />
          {isComplete && <circle cx="34" cy="6" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,6 33.5,7.5 36,4.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    case "debate":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Two figures debating */}
          <circle cx="12" cy="10" r="5" fill="currentColor" className="text-emerald-500" />
          <rect x="7" y="17" width="10" height="10" rx="2" fill="currentColor" className="text-emerald-500" />
          <circle cx="28" cy="10" r="5" fill="currentColor" className="text-red-500" />
          <rect x="23" y="17" width="10" height="10" rx="2" fill="currentColor" className="text-red-500" />
          {/* Speech bubbles */}
          <path d="M18 8 L22 6 L22 12 Z" fill="currentColor" className={cn("text-emerald-400", isActive && "animate-pulse")} />
          <path d="M22 14 L18 12 L18 18 Z" fill="currentColor" className={cn("text-red-400", isActive && "animate-pulse")} />
          {/* Scale */}
          <line x1="15" y1="34" x2="25" y2="34" stroke="currentColor" strokeWidth="1.5" className="text-rose-400" />
          <polygon points="20,30 17,34 23,34" fill="currentColor" className="text-rose-400" />
          {isComplete && <circle cx="34" cy="6" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,6 33.5,7.5 36,4.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    case "risk":
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={animClass} style={{ opacity }}>
          {/* Three judges */}
          <circle cx="10" cy="10" r="4" fill="currentColor" className="text-orange-500" />
          <rect x="6" y="16" width="8" height="8" rx="2" fill="currentColor" className="text-orange-500" />
          <circle cx="20" cy="8" r="4.5" fill="currentColor" className="text-orange-500" />
          <rect x="15" y="14" width="10" height="9" rx="2" fill="currentColor" className="text-orange-500" />
          <circle cx="30" cy="10" r="4" fill="currentColor" className="text-orange-500" />
          <rect x="26" y="16" width="8" height="8" rx="2" fill="currentColor" className="text-orange-500" />
          {/* Bench */}
          <rect x="4" y="26" width="32" height="3" rx="1" fill="currentColor" className="text-orange-400/40" />
          {/* Gavel */}
          <rect x="16" y="32" width="8" height="3" rx="1" fill="currentColor" className={cn("text-orange-400", isActive && "animate-gavel")} />
          <rect x="19" y="35" width="2" height="4" fill="currentColor" className="text-orange-400" />
          {isComplete && <circle cx="34" cy="4" r="4" fill="currentColor" className="text-emerald-500" />}
          {isComplete && <polyline points="32,4 33.5,5.5 36,2.5" fill="none" stroke="white" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      );

    default:
      return null;
  }
}

/* ── Live Analysis Panel (Real Agent Events) ─────────────── */

function LiveAnalysisPanel({
  symbol,
  runId,
  onCancel,
}: {
  symbol: string;
  runId?: string | null;
  onCancel?: () => void;
}) {
  const stream = useAnalysisStream(symbol);

  const totalPhases = LIVE_PHASES.length;
  const completedCount = stream.phases.filter((p) => p.status === "complete").length;
  const progressPct = (completedCount / totalPhases) * 100;

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
  };

  // Active phase detail is rendered inline on the journey rail
  const activePhaseState = stream.currentPhase
    ? stream.phases.find((p) => p.key === stream.currentPhase)
    : null;

  const ephemeralLine = stream.agentThinking
    ? trimEphemeralLine(stream.agentThinking)
    : stream.agentWriting
      ? trimEphemeralLine(stream.agentWriting)
      : null;

  const recentTools = activePhaseState?.tools.slice(-3) ?? [];

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Hero banner */}
      <div className="rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/5 to-transparent p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {stream.isComplete ? (
              <div className="rounded-full bg-emerald-500/10 p-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              </div>
            ) : (
              <div className="rounded-full bg-accent/10 p-3">
                <Loader2 className="h-6 w-6 text-accent animate-spin" />
              </div>
            )}
            <div>
              <h2 className="text-xl font-bold text-foreground">
                {stream.isComplete ? `${symbol} Complete` : `Analyzing ${symbol}`}
              </h2>
              <p className="text-xs text-muted-foreground">
                {stream.isComplete
                  ? "Refresh the run in the list to see the verdict and actions"
                  : stream.isConnected
                    ? "Streaming live from your AI investment committee"
                    : "Connecting to agent..."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-lg font-bold tabular-nums text-muted-foreground">
                {formatElapsed(stream.elapsedSeconds)}
              </span>
              {stream.isConnected && (
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] text-emerald-500 font-medium">LIVE</span>
                </div>
              )}
            </div>
            {onCancel && !stream.isComplete && (
              <button
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-500 transition-all hover:bg-red-500/20 hover:border-red-500/50 tap-scale"
                title="Stop analysis"
              >
                <StopCircle className="h-3.5 w-3.5" />
                Stop
              </button>
            )}
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-1.5">
          <div className="flex h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-accent transition-all duration-500 ease-out"
              style={{ width: `${stream.isComplete ? 100 : progressPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
            <span>{completedCount}/{totalPhases} phases</span>
            <span>{stream.lastToolPreview ?? "Starting..."}</span>
          </div>
        </div>
      </div>

      {/* Journey rail — 6 stations; active station expands */}
      <div className="rounded-xl border border-border bg-card p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Committee journey
          </span>
          {onCancel && !stream.isComplete && (
            <button
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-500 transition-colors hover:bg-red-500/20 sm:hidden"
              type="button"
            >
              <StopCircle className="h-3 w-3" />
              Stop
            </button>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
          {LIVE_PHASES.map((phase) => {
            const phaseState = stream.phases.find((p) => p.key === phase.key);
            const status = phaseState?.status ?? "pending";
            const isCurrent = stream.currentPhase === phase.key;
            const elapsedSec =
              status === "complete" &&
              phaseState?.completedAt &&
              phaseState.startedAt
                ? Math.max(0, Math.round((phaseState.completedAt - phaseState.startedAt) / 1000))
                : null;

            return (
              <div
                key={phase.key}
                className={cn(
                  "flex flex-col rounded-xl border transition-all duration-300 animate-fade-up",
                  isCurrent && status === "active"
                    ? "flex-[2] min-w-0 border-accent/40 bg-accent/5 p-3 sm:p-4"
                    : status === "complete"
                      ? cn("flex-1 min-w-0 p-2", phase.bgColor + "/5 border-transparent")
                      : "flex-1 min-w-0 border-border/30 p-2 opacity-45"
                )}
              >
                <div className="flex items-center gap-2">
                  <PersonaAvatar phaseKey={phase.key} status={status} size={isCurrent ? 40 : 32} />
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-[10px] font-bold leading-tight truncate",
                        status === "complete" ? phase.color : isCurrent ? "text-foreground" : "text-muted-foreground"
                      )}
                    >
                      {phase.shortLabel}
                    </p>
                    {elapsedSec != null && (
                      <p className="text-[9px] tabular-nums text-muted-foreground">{elapsedSec}s</p>
                    )}
                    {isCurrent && status === "active" && (
                      <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">
                        {phaseState?.currentActivity ?? phase.description}
                      </p>
                    )}
                  </div>
                  {isCurrent && status === "active" && (
                    <Loader2 className={cn("h-4 w-4 shrink-0 animate-spin", phase.color)} />
                  )}
                </div>

                {isCurrent && status === "active" && recentTools.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border/40 pt-2">
                    {recentTools.map((tool, i) => (
                      <span
                        key={`${tool.name}-${i}`}
                        className="inline-flex max-w-full items-center gap-1 rounded-md bg-muted/50 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                        title={tool.preview || tool.name}
                      >
                        {tool.status === "complete" ? (
                          <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-500" />
                        ) : (
                          <Loader2 className="h-2.5 w-2.5 shrink-0 animate-spin text-accent" />
                        )}
                        <span className="truncate">{tool.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {ephemeralLine && !stream.isComplete && (
          <p className="text-[11px] italic text-foreground/60 leading-snug line-clamp-2 border-t border-border/40 pt-2">
            {ephemeralLine}
          </p>
        )}
      </div>

      {/* Legacy active card removed — detail lives in expanded rail station */}

      {/* Error state */}
      {stream.error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
            <p className="text-xs text-red-500">{stream.error}</p>
          </div>
        </div>
      )}

      {/* All done — analysis artifact only (OD-AN-01: no silent proposal) */}
      {stream.isComplete && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-border/60 bg-muted/20 px-4 py-3 text-sm text-center">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span className="text-foreground/80">
              Committee finished — result saved on this analysis run
              {runId ? (
                <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                  ({runId.slice(0, 18)}…)
                </span>
              ) : null}
            </span>
          </div>
          <span className="text-xs text-muted-foreground max-w-md">
            Creates a proposal for your approval. Does not send an order. Select the run in the
            left rail and use <strong className="font-medium text-foreground/80">Draft plan</strong>{" "}
            when conviction is Buy or Strong Buy.
          </span>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   Educational Empty State
   ================================================================ */

function AnalysisEmptyState() {
  function focusTickerInput() {
    const input = document.querySelector<HTMLInputElement>('[placeholder="Enter ticker..."]');
    input?.focus();
  }

  return (
    <div className="relative flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-border/50 bg-card/30 px-6 py-12 text-center">
      <div
        className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(ellipse_at_center,var(--bg-secondary)_0%,transparent_70%)] opacity-90"
        aria-hidden
      />
      <div className="relative z-10 max-w-md space-y-4">
        <Microscope className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Put one name in front of the committee
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Type a ticker in the search on the left, or open{" "}
          <Link href="/discover" className="font-medium text-accent hover:underline">
            Discover
          </Link>{" "}
          and use Deep Analyze to arrive with plan context.
        </p>
        <button
          type="button"
          onClick={focusTickerInput}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground shadow-[var(--shadow-sm)] transition-all hover:brightness-110 tap-scale"
        >
          <Search className="h-4 w-4" />
          Analyze a symbol
        </button>
        <p className="text-[11px] text-muted-foreground/80">
          AI proposes conviction. You approve every order.
        </p>
      </div>
    </div>
  );
}

/* ================================================================
   Main Page
   ================================================================ */

export default function AnalysisPage() {
  return (
    <Suspense fallback={<AnalysisPageSkeleton />}>
      <AnalysisPageInner />
    </Suspense>
  );
}

function AnalysisPageSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-32" />
        <Skeleton className="mt-1.5 h-4 w-64" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <div className="space-y-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

function AnalysisPageInner() {
  const searchParams = useSearchParams();
  const { data: serverModeData } = useSWR<{ mode: string }>(
    "/api/settings/mode",
    fetcher
  );
  const serverTradingMode: TradingMode =
    serverModeData?.mode?.toUpperCase() === "LIVE" ? "LIVE" : "PAPER";
  const { data, isLoading, mutate } = usePersistedAnalysisRuns();
  const { trigger: triggerAnalysis, isMutating: isTriggering } = useTriggerAnalysis();
  const { trigger: cancelAnalysis } = useCancelAnalysis();
  const { data: runsData } = useAnalysisRuns();

  const analyses = useMemo(() => {
    const rows = (data?.runs ?? []).map(runToAnalysisEntry);
    return [...rows].sort((a, b) => {
      const aHas = hasAnyAnalysis(a);
      const bHas = hasAnyAnalysis(b);
      if (aHas !== bHas) return aHas ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [data]);

  // Selection state (runId)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<PhaseKey | null>(null);
  const [runningSymbol, setRunningSymbol] = useState<string | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const autoTriggered = useRef(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; symbol: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [draftingPlan, setDraftingPlan] = useState(false);

  const discoverHandoff = useMemo(
    () => !!(searchParams.get("setup") || searchParams.get("entry")),
    [searchParams]
  );
  const urlSymbol = searchParams.get("symbol")?.toUpperCase() ?? null;

  // Auto-select from URL params or first item
  useEffect(() => {
    const urlSymbol = searchParams.get("symbol");
    if (urlSymbol && analyses.length > 0) {
      const match = analyses.find((a) => a.symbol === urlSymbol.toUpperCase());
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from URL
      if (match) setSelectedId(match.runId);
    } else if (!selectedId && analyses.length > 0) {
      const firstWithAnalysis = analyses.find(hasAnyAnalysis);
      if (firstWithAnalysis) setSelectedId(firstWithAnalysis.runId);
    }
  }, [analyses, searchParams, selectedId]);

  // Deep-link: /analysis?symbol=X&auto=1&entry=&stop=&target=&setup= triggers once
  useEffect(() => {
    const urlSymbol = searchParams.get("symbol")?.toUpperCase();
    const shouldAuto =
      searchParams.get("auto") === "1" || searchParams.get("run") === "1";
    if (!urlSymbol || !shouldAuto || autoTriggered.current || isTriggering || runningSymbol)
      return;
    autoTriggered.current = true;
    const entryPrice = searchParams.get("entry")
      ? parseFloat(searchParams.get("entry")!)
      : undefined;
    const stopPrice = searchParams.get("stop")
      ? parseFloat(searchParams.get("stop")!)
      : undefined;
    const targetPrice = searchParams.get("target")
      ? parseFloat(searchParams.get("target")!)
      : undefined;
    const setupType = searchParams.get("setup") ?? undefined;
    void (async () => {
      try {
        setRunningSymbol(urlSymbol);
        const res = await triggerAnalysis({
          symbol: urlSymbol,
          setupType: setupType || undefined,
          entryPrice: Number.isFinite(entryPrice) ? entryPrice : undefined,
          stopPrice: Number.isFinite(stopPrice) ? stopPrice : undefined,
          targetPrice: Number.isFinite(targetPrice) ? targetPrice : undefined,
        });
        if (res?.runId) {
          setActiveRunId(res.runId);
          setSelectedId(res.runId);
        }
      } catch (err) {
        setRunningSymbol(null);
        toast.error("Analysis failed", {
          description: err instanceof Error ? err.message : "Trigger failed",
        });
      }
    })();
  }, [searchParams, isTriggering, runningSymbol, triggerAnalysis]);

  // Track running analyses
  useEffect(() => {
    const activeRun = runsData?.runs?.find((r: AnalysisRun) => r.status === "RUNNING");
    if (activeRun) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from poll
      setRunningSymbol(activeRun.symbol);
      setActiveRunId(activeRun.runId);
    } else if (runningSymbol && !isTriggering) {
      setRunningSymbol(null);
      mutate();
    }
  }, [runsData, isTriggering, runningSymbol, mutate]);

  const selected = analyses.find((a) => a.runId === selectedId) ?? null;

  // Trigger handler — validates ticker and shows proper error messages
  const handleTriggerAnalysis = useCallback(
    async (symbol: string) => {
      try {
        setRunningSymbol(symbol);
        const res = await triggerAnalysis({ symbol });
        if (res?.runId) {
          setActiveRunId(res.runId);
          setSelectedId(res.runId);
        }
      } catch (err: unknown) {
        setRunningSymbol(null);
        setActiveRunId(null);
        const message = err instanceof Error ? err.message : "Analysis trigger failed";

        if (message.includes("not found")) {
          toast.error("Invalid ticker", {
            description: message,
            duration: 5000,
          });
        } else if (message.includes("halted")) {
          toast.warning("Stock halted", {
            description: message,
            duration: 5000,
          });
        } else if (message.includes("already in progress")) {
          toast.info("Analysis running", {
            description: `Analysis for ${symbol} is already in progress.`,
          });
        } else {
          toast.error("Analysis failed", { description: message });
        }
      }
    },
    [triggerAnalysis]
  );

  // Cancel handler
  const handleCancelAnalysis = useCallback(async () => {
    if (!runningSymbol) return;
    try {
      await cancelAnalysis({ symbol: runningSymbol });
      setRunningSymbol(null);
      toast.info("Analysis cancelled", {
        description: `Stopped analysis for ${runningSymbol}.`,
      });
    } catch {
      toast.error("Cancel failed", {
        description: "Could not cancel the analysis. It may have already completed.",
      });
    }
  }, [runningSymbol, cancelAnalysis]);

  // Delete handler
  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/analysis/runs/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Analysis deleted", { description: `${deleteTarget.symbol} removed` });
        if (selectedId === deleteTarget.id) {
          setSelectedId(null);
          setActivePhase(null);
        }
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error("Delete failed", { description: body.error ?? "Unknown error" });
      }
    } catch {
      toast.error("Delete failed", { description: "Network error" });
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
      mutate();
    }
  }, [deleteTarget, selectedId, mutate]);

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // "/" to focus search
      if (e.key === "/" && !e.metaKey && !e.ctrlKey) {
        const input = document.querySelector<HTMLInputElement>('[placeholder="Enter ticker..."]');
        if (input && document.activeElement !== input) {
          e.preventDefault();
          input.focus();
        }
      }

      // Arrow keys for list navigation
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const idx = analyses.findIndex((a) => a.runId === selectedId);
        if (e.key === "ArrowDown" && idx < analyses.length - 1) {
          e.preventDefault();
          setSelectedId(analyses[idx + 1].runId);
          setActivePhase(null);
        } else if (e.key === "ArrowUp" && idx > 0) {
          e.preventDefault();
          setSelectedId(analyses[idx - 1].runId);
          setActivePhase(null);
        }
      }

      // Tab for pipeline phases
      if (e.key === "Tab" && selected && activePhase !== null) {
        const phaseIdx = PHASES.findIndex((p) => p.key === activePhase);
        if (!e.shiftKey && phaseIdx < PHASES.length - 1) {
          const next = PHASES.slice(phaseIdx + 1).find((p) => phaseHasData(selected, p.key));
          if (next) { e.preventDefault(); setActivePhase(next.key); }
        } else if (e.shiftKey && phaseIdx > 0) {
          const prev = [...PHASES.slice(0, phaseIdx)].reverse().find((p) => phaseHasData(selected, p.key));
          if (prev) { e.preventDefault(); setActivePhase(prev.key); }
        }
      }

      // Escape to deselect phase
      if (e.key === "Escape" && activePhase !== null) {
        setActivePhase(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [analyses, selectedId, selected, activePhase]);

  /* ── Loading ──────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-32" />
          <Skeleton className="mt-1.5 h-4 w-64" />
        </div>
        <div className="grid gap-6" style={{ gridTemplateColumns: "380px 1fr" }}>
          <div className="space-y-3">
            <Skeleton className="h-11 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-2xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  /* ── Page ─────────────────────────────────────────────── */

  return (
    <div className="relative space-y-5">
      <div
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        aria-hidden
      >
        <div className="absolute left-1/2 top-[-120px] h-[520px] w-[min(100%,960px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,var(--bg-secondary)_0%,transparent_68%)] opacity-80" />
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-foreground">Analysis</h1>
            <ModeBadge />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Your AI investment committee
          </p>
        </div>
      </div>

      {/* Master/Detail Grid */}
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* ── Left Panel: Command Bar + List ───────────── */}
        <div className="space-y-3 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto lg:pr-1">
          {/* Command bar */}
          <AnalysisCommandBar
            proposals={analyses}
            runningSymbol={runningSymbol}
            onTrigger={handleTriggerAnalysis}
            onCancel={handleCancelAnalysis}
          />

          {/* Analysis list */}
          {analyses.length > 0 ? (
            <div className="space-y-2 stagger-children">
              {analyses.map((entry) => (
                <AnalysisListItem
                  key={entry.runId}
                  entry={entry}
                  isActive={selectedId === entry.runId}
                  onClick={() => {
                    setSelectedId(entry.runId);
                    setActivePhase(null);
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No analysis runs yet — enter a ticker or open Deep Analyze from Discover
            </div>
          )}
        </div>

        {/* ── Right Panel: Detail View ─────────────────── */}
        <div className="relative min-w-0 space-y-5">
          {selected && !runningSymbol && (
            <div
              className="pointer-events-none absolute -inset-x-4 top-0 h-64 bg-[radial-gradient(ellipse_at_top,var(--bg-tertiary)_0%,transparent_75%)] opacity-60 rounded-3xl"
              aria-hidden
            />
          )}
          {/* Running analysis — live experience */}
          {runningSymbol ? (
            <LiveAnalysisPanel
              symbol={runningSymbol}
              runId={activeRunId}
              onCancel={handleCancelAnalysis}
            />
          ) : selected ? (
            <div className="relative space-y-5">
              <AnalysisContextStrip
                entry={selected}
                fromDiscover={discoverHandoff && selected.symbol === urlSymbol}
              />

              <VerdictHero entry={selected} />

              <AnalysisActionsRow
                entry={selected}
                serverTradingMode={serverTradingMode}
                rerunDisabled={!!runningSymbol}
                drafting={draftingPlan}
                onRerun={() => handleTriggerAnalysis(selected.symbol)}
                onDelete={() =>
                  setDeleteTarget({ id: selected.runId, symbol: selected.symbol })
                }
                onDraft={async () => {
                  try {
                    setDraftingPlan(true);
                    const res = await draftProposalFromRun(selected.runId);
                    toast.success(
                      res.alreadyExists ? "Already drafted" : "Draft proposal created",
                      { description: res.message }
                    );
                    mutate();
                  } catch (err) {
                    toast.error("Draft Plan blocked", {
                      description:
                        err instanceof Error ? err.message : "Could not create proposal",
                    });
                  } finally {
                    setDraftingPlan(false);
                  }
                }}
              />

              {hasAnyAnalysis(selected) && (
                <PipelineJourney
                  entry={selected}
                  activePhase={activePhase}
                  onSelectPhase={setActivePhase}
                />
              )}

              {activePhase && hasAnyAnalysis(selected) && (
                <div
                  key={activePhase}
                  className="rounded-xl border border-border/60 bg-card/40 p-5 animate-fade-up"
                >
                  <PhaseDetail entry={selected} phase={activePhase} />
                </div>
              )}

              {!activePhase && hasAnyAnalysis(selected) && (
                <div className="rounded-xl border border-border/50 bg-muted/10 p-4 text-center text-sm text-muted-foreground">
                  <Sparkles className="h-4 w-4 inline-block mr-1.5 text-accent" />
                  Click any phase in the pipeline above to read the analyst&apos;s report
                </div>
              )}

              {!hasAnyAnalysis(selected) && (
                <Card className="p-6 text-center space-y-3">
                  <Brain className="h-8 w-8 text-muted-foreground mx-auto" />
                  <p className="text-sm text-muted-foreground">
                    No multi-perspective payload on this run yet — re-run analysis if it failed.
                  </p>
                  <button
                    onClick={() => handleTriggerAnalysis(selected.symbol)}
                    disabled={!!runningSymbol}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent text-accent-foreground px-4 py-2 text-sm font-medium shadow-[var(--shadow-sm)] transition-all hover:brightness-110 tap-scale disabled:opacity-50"
                  >
                    <Brain className="h-4 w-4" />
                    Run Analysis on {selected.symbol}
                  </button>
                </Card>
              )}
            </div>
          ) : (
            /* Empty state — no analyses at all */
            <AnalysisEmptyState />
          )}
        </div>
      </div>

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Analysis</DialogTitle>
            <DialogDescription>
              Delete the analysis run for <strong>{deleteTarget?.symbol}</strong>?
              This removes the saved committee result from history. Linked proposals are not deleted. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-loss/90 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-loss active:scale-[0.98] disabled:opacity-50"
            >
              {isDeleting ? (
                <span className="flex items-center justify-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Deleting...</span>
              ) : "Delete"}
            </button>
            <button
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.98]"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Keyboard hints (subtle) */}
      <div className="hidden lg:flex items-center justify-center gap-4 text-[10px] text-muted-foreground/50 pb-2">
        <span><kbd className="rounded border border-border/50 px-1 py-0.5 text-[9px]">/</kbd> Search</span>
        <span><kbd className="rounded border border-border/50 px-1 py-0.5 text-[9px]">↑↓</kbd> Navigate</span>
        <span><kbd className="rounded border border-border/50 px-1 py-0.5 text-[9px]">Tab</kbd> Phases</span>
        <span><kbd className="rounded border border-border/50 px-1 py-0.5 text-[9px]">Esc</kbd> Back</span>
      </div>
    </div>
  );
}
