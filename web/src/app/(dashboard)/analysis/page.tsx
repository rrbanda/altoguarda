"use client";

import "./analysis-stage.css";

import { useState, useEffect, useCallback, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Brain,
  BarChart3,
  DollarSign,
  MessageCircle,
  Newspaper,
  Scale,
  Shield,
  Lightbulb,
  Clock,
  Search,
  Loader2,
  AlertTriangle,
  ArrowRight,
  Trash2,
  StopCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency } from "@/lib/utils";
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
  size = "default",
  autoFocus = false,
  showRecents = true,
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
  onCancel?: () => void;
  size?: "default" | "lg";
  autoFocus?: boolean;
  showRecents?: boolean;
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

  useEffect(() => {
    if (autoFocus && inputRef.current && !isRunning) {
      inputRef.current.focus();
    }
  }, [autoFocus, isRunning]);

  return (
    <div className="relative w-full">
      <div
        className={cn(
          "analysis-command-input",
          size === "lg" && "analysis-command-input--lg",
          isRunning && "analysis-command-input--running"
        )}
      >
        {isRunning ? (
          <Loader2 className={cn("text-accent animate-spin shrink-0", size === "lg" ? "h-5 w-5" : "h-4 w-4")} />
        ) : (
          <Search className={cn("text-muted-foreground shrink-0", size === "lg" ? "h-5 w-5" : "h-4 w-4")} />
        )}
        <input
          id="analysis-ticker-input"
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
          placeholder="Enter ticker (e.g. NVDA)"
          aria-label="Ticker symbol"
          className={cn(
            "flex-1 bg-transparent text-foreground placeholder:text-muted-foreground outline-none disabled:opacity-60",
            size === "lg" ? "text-base" : "text-sm"
          )}
        />
        {isRunning && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-500 transition-all hover:bg-red-500/20 tap-scale"
          >
            <StopCircle className="h-3 w-3" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isRunning || !input.trim()}
            className={cn(
              "rounded-lg font-semibold transition-all tap-scale shrink-0",
              size === "lg" ? "px-4 py-2 text-sm" : "px-3 py-1 text-xs",
              isRunning || !input.trim()
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-foreground text-background hover:opacity-90"
            )}
          >
            Analyze
          </button>
        )}
      </div>

      {showSuggestions && suggestions.length > 0 && !isRunning && (
        <div className="absolute z-20 mt-1.5 w-full rounded-xl border border-border bg-card shadow-[var(--shadow-lg)] overflow-hidden text-left">
          {suggestions.map((s) => (
            <button
              key={s.symbol}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setInput(s.symbol);
                setShowSuggestions(false);
                setTimeout(() => handleSubmit(), 0);
              }}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted/50"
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

      {showRecents && !isRunning && recentSymbols.length > 0 && !input && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Recent</span>
          {recentSymbols.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setInput(s);
                onTrigger(s);
              }}
              className="rounded-md border border-border/60 bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground/80 transition-colors hover:bg-muted tap-scale"
            >
              {s}
            </button>
          ))}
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
      type="button"
      onClick={onClick}
      className={cn(
        "analysis-history-rail__item tap-scale",
        isActive && "analysis-history-rail__item--active",
        !hasData && !failed && "opacity-50",
        failed && "opacity-90"
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold tabular-nums text-foreground">{entry.symbol}</span>
        <div className="flex items-center gap-2 shrink-0 text-[10px] font-semibold uppercase tracking-wide">
          {failed && <span className="text-loss">Failed</span>}
          {!failed && needsReview && <span className="text-muted-foreground">Review</span>}
          {!failed && runStatus === "RUNNING" && (
            <span className="inline-flex items-center gap-1 text-accent">
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
              Live
            </span>
          )}
          {conviction.label !== "Pending" && !needsReview && !failed && (
            <span className={cn("analysis-history-rail__conviction", conviction.text)}>
              {conviction.label}
            </span>
          )}
        </div>
      </div>

      {failed && entry.errorMessage && (
        <p className="mt-1 text-[10px] leading-snug text-loss/90 line-clamp-2">{entry.errorMessage}</p>
      )}

      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        {entry.companyName && <span className="truncate max-w-[8rem]">{entry.companyName}</span>}
        {entry.setupType && (
          <>
            <span aria-hidden>·</span>
            <span>{entry.setupType}</span>
          </>
        )}
        <span className="ml-auto shrink-0">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
        </span>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>
          {completed}/{PHASES.length} phases
        </span>
        {rr && <span>R:R {rr}:1</span>}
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
    <div className="analysis-context-strip">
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
    <div className="analysis-actions space-y-2 animate-fade-up">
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
    <section className={cn("analysis-verdict-band", conviction.bg)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className={cn("analysis-verdict-band__wordmark", conviction.text)}>{wordmark}</p>
          {(entry.companyName || sector) && (
            <p className="mt-2 text-sm text-muted-foreground">
              {entry.companyName && (
                <span className="font-medium text-foreground/80">{entry.companyName}</span>
              )}
              {entry.companyName && sector && <span> · </span>}
              {sector && <span>{sector}</span>}
              {entry.timeHorizon && (
                <>
                  <span> · </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {entry.timeHorizon}
                  </span>
                </>
              )}
            </p>
          )}
          {thesis ? (
            <p className="analysis-verdict-band__thesis">{thesis}</p>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Committee narrative will appear here when analysis completes.
            </p>
          )}

          <div className="analysis-verdict-band__levels">
            <span className="text-sm text-muted-foreground">
              Entry{" "}
              <span className="analysis-verdict-band__level-value text-foreground">
                {formatCurrency(entry.entryPrice)}
              </span>
            </span>
            <span className="text-sm text-muted-foreground">
              Stop{" "}
              <span className="analysis-verdict-band__level-value text-loss">
                {formatCurrency(entry.stopPrice)}
              </span>
            </span>
            <span className="text-sm text-muted-foreground">
              Target{" "}
              <span className="analysis-verdict-band__level-value text-foreground">
                {formatCurrency(entry.targetPrice)}
              </span>
            </span>
            {rr && (
              <span className="text-sm text-muted-foreground">
                R:R{" "}
                <span className="analysis-verdict-band__level-value text-foreground">{rr}:1</span>
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Suggested levels — not risk-checked
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right shrink-0">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
          {entry.confidence && (
            <span className="text-[11px] text-muted-foreground">{entry.confidence} confidence</span>
          )}
          {entry.instrumentIdentity?.exchange && (
            <span className="text-[10px] text-muted-foreground">{entry.instrumentIdentity.exchange}</span>
          )}
        </div>
      </div>
    </section>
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
  const completed = completedPhaseCount(entry);
  const progressPct = (completed / PHASES.length) * 100;

  return (
    <div className="analysis-journey-rail">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Committee evidence
        </span>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {completed}/{PHASES.length}
        </span>
      </div>
      <div className="analysis-journey-rail__progress" aria-hidden>
        <div
          className="analysis-journey-rail__progress-fill"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="analysis-magazine__tabs">
        {PHASES.map((phase, i) => {
          const has = phaseHasData(entry, phase.key);
          const isActive = activePhase === phase.key;
          const isRunning = runningPhaseIndex === i;
          const metric = phaseMetric(entry, phase.key);

          return (
            <button
              key={phase.key}
              type="button"
              disabled={!has}
              onClick={() => has && onSelectPhase(phase.key)}
              className={cn(
                "analysis-magazine__tab",
                isActive && "analysis-magazine__tab--active",
                !has && "opacity-40 cursor-not-allowed"
              )}
              title={phase.description}
            >
              {phase.shortLabel}
              {metric ? ` · ${metric}` : ""}
              {isRunning && " …"}
            </button>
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
  return (
    <div className="analysis-phase-crossfade space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className={cn("text-sm font-bold uppercase tracking-wide", phase.color)}>{phase.label}</h3>
        {report.score && (
          <span className="text-sm font-bold tabular-nums text-foreground">{report.score}</span>
        )}
      </div>
      <blockquote className="analysis-magazine__pullquote">{report.summary}</blockquote>
      {report.signals && report.signals.length > 0 && (
        <div className="analysis-magazine__signals">
          {report.signals.map((s, i) => (
            <span key={i} className="analysis-magazine__signal">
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
    <div className="analysis-phase-crossfade space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">Bull / Bear debate</h3>
      {(entry.bullCase || entry.bearCase) && (
        <div className="analysis-magazine__debate">
          {entry.bullCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bull">
              <p className="text-[10px] font-bold uppercase tracking-wider text-profit mb-2">Bull</p>
              <p className="analysis-magazine__prose">{entry.bullCase}</p>
            </div>
          )}
          {entry.bearCase && (
            <div className="analysis-magazine__debate-col analysis-magazine__debate-col--bear">
              <p className="text-[10px] font-bold uppercase tracking-wider text-loss mb-2">Bear</p>
              <p className="analysis-magazine__prose">{entry.bearCase}</p>
            </div>
          )}
        </div>
      )}
      {entry.debateSummary && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Synthesis
          </span>
          <p className="mt-1 analysis-magazine__prose">{entry.debateSummary}</p>
        </div>
      )}
    </div>
  );
}

function RiskPhaseDetail({ assessment }: { assessment: RiskAssessment }) {
  const perspectives = [
    { key: "aggressive", data: assessment.aggressive, label: "Aggressive" },
    { key: "conservative", data: assessment.conservative, label: "Conservative" },
    { key: "neutral", data: assessment.neutral, label: "Neutral" },
  ].filter((p) => p.data);

  return (
    <div className="analysis-phase-crossfade space-y-4">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">Risk panel</h3>
      <div className="analysis-magazine__risk-grid">
        {perspectives.map(({ key, data, label }) => (
          <div key={key} className="analysis-magazine__risk-panel">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                {label}
              </span>
              <span className="text-[10px] font-bold uppercase text-foreground/80 text-right leading-tight">
                {data!.recommendation}
              </span>
            </div>
            <p className="analysis-magazine__prose flex-1">{data!.reasoning}</p>
          </div>
        ))}
      </div>
      {assessment.consensus && (
        <div className="analysis-magazine__synthesis">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Consensus
          </span>
          <p className="mt-1 analysis-magazine__prose">{assessment.consensus}</p>
        </div>
      )}
    </div>
  );
}

function LessonsPhaseDetail({ lessons }: { lessons: PastLesson[] }) {
  return (
    <div className="analysis-phase-crossfade space-y-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-foreground/90">Past lessons</h3>
      <div className="space-y-3">
        {lessons.map((lesson, i) => {
          const rMult = Number(lesson.rMultiple) || 0;
          return (
            <blockquote key={i} className="analysis-magazine__pullquote">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-1">
                {lesson.symbol} · {lesson.setupType} · {rMult >= 0 ? "+" : ""}
                {rMult.toFixed(1)}R · {lesson.thesisOutcome}
              </span>
              {lesson.lesson}
            </blockquote>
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

/* ── Live Analysis Panel (Real Agent Events) ─────────────── */

function LiveAnalysisPanel({
  symbol,
  runId,
  onCancel,
  onTerminal,
}: {
  symbol: string;
  runId?: string | null;
  onCancel?: () => void;
  /** Fired when backend emits analysis.complete or analysis.error (lifecycle handoff). */
  onTerminal?: (result: {
    kind: "complete" | "error";
    runId?: string | null;
    convictionRating?: string | null;
    status?: string;
    error?: string | null;
  }) => void;
}) {
  const stream = useAnalysisStream(symbol);
  const handedOff = useRef(false);

  useEffect(() => {
    if (handedOff.current) return;
    if (stream.isComplete) {
      handedOff.current = true;
      onTerminal?.({
        kind: "complete",
        runId: stream.completeMeta?.runId ?? runId,
        convictionRating: stream.completeMeta?.convictionRating,
        status: stream.completeMeta?.status,
      });
      return;
    }
    if (stream.error) {
      handedOff.current = true;
      onTerminal?.({
        kind: "error",
        runId,
        error: stream.error,
      });
    }
  }, [
    stream.isComplete,
    stream.error,
    stream.completeMeta,
    runId,
    onTerminal,
  ]);

  const totalPhases = LIVE_PHASES.length;
  const completedCount = stream.phases.filter((p) => p.status === "complete").length;
  const progressPct = (completedCount / totalPhases) * 100;

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
  };

  const ephemeralLine = stream.agentThinking
    ? trimEphemeralLine(stream.agentThinking)
    : stream.agentWriting
      ? trimEphemeralLine(stream.agentWriting)
      : null;

  return (
    <div className="analysis-main-stage animate-fade-up">
      <div className="analysis-live-header">
        <div>
          <h2 className="text-lg font-bold text-foreground">
            {stream.isComplete ? `${symbol} complete` : `Committee on ${symbol}`}
          </h2>
          <p className="text-xs text-muted-foreground">
            {stream.error
              ? "Run failed — see error below"
              : stream.isComplete
                ? stream.completeMeta?.status === "REVIEW"
                  ? "Persisted as REVIEW — incomplete evidence"
                  : "Persisted — opening verdict…"
                : stream.isConnected
                  ? "Hermes streaming · phases update from tool events"
                  : "Waiting for analysis.started…"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tabular-nums text-muted-foreground">
            {formatElapsed(stream.elapsedSeconds)}
          </span>
          {onCancel && !stream.isComplete && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-loss/30 bg-loss/5 px-3 py-1.5 text-xs font-semibold text-loss transition-colors hover:bg-loss/10 tap-scale"
              title="Stop analysis"
            >
              <StopCircle className="h-3.5 w-3.5" />
              Stop
            </button>
          )}
        </div>
      </div>

      <div className="analysis-journey-rail">
        <div className="analysis-journey-rail__progress">
          <div
            className="analysis-journey-rail__progress-fill"
            style={{ width: `${stream.isComplete ? 100 : progressPct}%` }}
          />
        </div>
        <div className="analysis-journey-rail__track">
          {LIVE_PHASES.map((phase) => {
            const phaseState = stream.phases.find((p) => p.key === phase.key);
            const status = phaseState?.status ?? "pending";
            const isCurrent = stream.currentPhase === phase.key && status === "active";
            const elapsedSec =
              status === "complete" &&
              phaseState?.completedAt &&
              phaseState.startedAt
                ? Math.max(0, Math.round((phaseState.completedAt - phaseState.startedAt) / 1000))
                : null;
            const stationTools =
              isCurrent ? (phaseState?.tools.slice(-3) ?? []) : [];

            return (
              <div
                key={phase.key}
                className={cn(
                  "analysis-station",
                  isCurrent && "analysis-station--active",
                  status === "complete" && "analysis-station--complete",
                  status === "pending" && "analysis-station--pending"
                )}
              >
                <p className={cn("analysis-station__persona", isCurrent && phase.color)}>
                  {isCurrent ? phase.label : phase.shortLabel}
                </p>
                {isCurrent && (
                  <p className="analysis-station__mandate">
                    {phaseState?.currentActivity ?? phase.description}
                  </p>
                )}
                {elapsedSec != null && !isCurrent && (
                  <p className="text-[9px] tabular-nums text-muted-foreground mt-0.5">{elapsedSec}s</p>
                )}
                {isCurrent && status === "active" && (
                  <Loader2 className={cn("h-4 w-4 mt-1 animate-spin", phase.color)} />
                )}
                {stationTools.length > 0 && (
                  <div className="analysis-station__ticker">
                    {stationTools.map((tool, i) => (
                      <span
                        key={`${tool.name}-${i}`}
                        className="analysis-station__tool"
                        title={tool.preview || tool.name}
                      >
                        {tool.status === "complete" ? "done " : "run "}
                        {tool.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {ephemeralLine && !stream.isComplete && (
          <p className="analysis-live-think">{ephemeralLine}</p>
        )}
      </div>

      {stream.error && (
        <div className="space-y-2">
          <div className="rounded-lg border border-loss/20 bg-loss/5 px-4 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-loss shrink-0" />
              <p className="text-xs text-loss">{stream.error}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Failed runs stay in history — open the run and choose Re-run.
          </p>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   Educational Empty State
   ================================================================ */

function AnalysisEmptyState({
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
  return (
    <div className="analysis-empty-hero">
      <div className="analysis-empty-hero__inner">
        <p className="analysis-empty-hero__eyebrow">Investment committee</p>
        <h2 className="analysis-empty-hero__headline">
          Put one name in front
          <br />
          of the committee
        </h2>
        <p className="analysis-empty-hero__support">
          Enter a ticker to start a multi-perspective run, or open{" "}
          <Link href="/discover" className="font-semibold text-foreground underline-offset-4 hover:underline">
            Discover
          </Link>{" "}
          and use Deep Analyze with plan context.
        </p>
        <div className="analysis-empty-hero__command">
          <AnalysisCommandBar
            proposals={proposals}
            runningSymbol={runningSymbol}
            onTrigger={onTrigger}
            onCancel={onCancel}
            size="lg"
            autoFocus
            showRecents
          />
        </div>
        <p className="analysis-empty-hero__footer">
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
      setActiveRunId(null);
      toast.info("Analysis cancelled", {
        description: `Stopped analysis for ${runningSymbol}.`,
      });
      mutate();
    } catch {
      toast.error("Cancel failed", {
        description: "Could not cancel the analysis. It may have already completed.",
      });
    }
  }, [runningSymbol, cancelAnalysis, mutate]);

  /** Live → Complete/Failed handoff (mirrors analysis.complete / analysis.error). */
  const handleLiveTerminal = useCallback(
    (result: {
      kind: "complete" | "error";
      runId?: string | null;
      convictionRating?: string | null;
      status?: string;
      error?: string | null;
    }) => {
      const rid = result.runId ?? activeRunId;
      setRunningSymbol(null);
      if (rid) setSelectedId(rid);
      setActiveRunId(rid);
      void mutate();
      if (result.kind === "error") {
        toast.error("Analysis failed", {
          description: result.error ?? "Committee run ended with an error",
        });
      } else if (result.status === "REVIEW" || !result.convictionRating) {
        toast.message("Analysis needs review", {
          description: "Incomplete evidence — open the run for details",
        });
      }
    },
    [activeRunId, mutate]
  );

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

  // UI modes from feature-analysis-ui-lifecycle.md
  const showEmptyLanding = !runningSymbol && analyses.length === 0;
  const showHistoryRail = analyses.length > 0;

  return (
    <div
      className={cn(
        "analysis-stage",
        showEmptyLanding && "analysis-stage--empty",
        runningSymbol && !showHistoryRail && "analysis-stage--live-solo"
      )}
    >
      <div
        className={cn(
          "analysis-atmosphere",
          (selected || runningSymbol) && "analysis-atmosphere--symbol"
        )}
        aria-hidden
      />

      <header
        className={cn(
          "analysis-stage-header",
          showEmptyLanding && "analysis-stage-header--empty"
        )}
      >
        <div className="analysis-stage-header__title-block">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Analysis</h1>
            <ModeBadge />
          </div>
          {!showEmptyLanding && (
            <p className="mt-1 text-sm text-muted-foreground hidden sm:block">
              {runningSymbol
                ? `Live committee · ${runningSymbol}`
                : "Your AI investment committee"}
            </p>
          )}
        </div>
        {!showEmptyLanding && (
          <div className="analysis-stage-header__command">
            <AnalysisCommandBar
              proposals={analyses}
              runningSymbol={runningSymbol}
              onTrigger={handleTriggerAnalysis}
              onCancel={handleCancelAnalysis}
              showRecents={false}
            />
          </div>
        )}
      </header>

      {showEmptyLanding ? (
        <AnalysisEmptyState
          proposals={analyses}
          runningSymbol={runningSymbol}
          onTrigger={handleTriggerAnalysis}
          onCancel={handleCancelAnalysis}
        />
      ) : (
        <div
          className={cn(
            "analysis-stage-layout",
            !showHistoryRail && "analysis-stage-layout--solo"
          )}
        >
          {showHistoryRail && (
            <aside className="analysis-history-rail" aria-label="Recent analysis runs">
              <p className="analysis-history-rail__label">Recent runs</p>
              {analyses.map((entry) => (
                <AnalysisListItem
                  key={entry.runId}
                  entry={entry}
                  isActive={selectedId === entry.runId && !runningSymbol}
                  onClick={() => {
                    setSelectedId(entry.runId);
                    setActivePhase(null);
                  }}
                />
              ))}
            </aside>
          )}

          <div className="analysis-main-stage">
            {runningSymbol ? (
              <LiveAnalysisPanel
                symbol={runningSymbol}
                runId={activeRunId}
                onCancel={handleCancelAnalysis}
                onTerminal={handleLiveTerminal}
              />
            ) : selected ? (
              <>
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
                  <div key={activePhase} className="analysis-magazine analysis-phase-crossfade">
                    <div className="analysis-magazine__body">
                      <PhaseDetail entry={selected} phase={activePhase} />
                    </div>
                  </div>
                )}

                {!activePhase && hasAnyAnalysis(selected) && (
                  <p className="text-center text-sm text-muted-foreground py-2">
                    Select a phase above to read the committee evidence
                  </p>
                )}

                {!hasAnyAnalysis(selected) && (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-sm text-muted-foreground">
                      No committee payload on this run yet — re-run if it failed or timed out.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleTriggerAnalysis(selected.symbol)}
                      disabled={!!runningSymbol}
                      className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-muted/40 tap-scale disabled:opacity-50"
                    >
                      Re-run {selected.symbol}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="analysis-main-stage__idle">
                <p className="text-sm text-muted-foreground">
                  Select a run from the left, or enter a ticker above.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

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
              type="button"
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-loss/90 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-loss active:scale-[0.98] disabled:opacity-50"
            >
              {isDeleting ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Deleting...
                </span>
              ) : (
                "Delete"
              )}
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
              className="flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm font-semibold text-muted-foreground transition-all hover:bg-muted/80 active:scale-[0.98]"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
