"use client";

import { useState, useEffect, useCallback, useRef, useMemo, Suspense } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, GettingStartedSteps } from "@/components/ui/EmptyState";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { useProposals } from "@/lib/hooks/use-proposals";
import {
  useTriggerAnalysis,
  useAnalysisRuns,
  type AnalysisRun,
} from "@/lib/hooks/use-analysis";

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
  return completedPhaseCount(entry) > 0;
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
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
}) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Recent analyses from localStorage
  const [recentSymbols, setRecentSymbols] = useState<string[]>([]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem("analysis_recent");
      if (stored) setRecentSymbols(JSON.parse(stored));
    } catch { /* ignore */ }
  }, []);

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
            : "border-border bg-card hover:border-border/80 focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--accent),0_0_16px_rgba(99,102,241,0.15)]"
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

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-xl border p-3.5 transition-all duration-200 tap-scale",
        isActive
          ? cn("border-accent/40 bg-accent/5", conviction.glow)
          : "border-border bg-card hover:border-border/80 hover:shadow-[var(--shadow-sm)]",
        !hasData && "opacity-60"
      )}
    >
      {/* Row 1: Symbol + Conviction */}
      <div className="flex items-center justify-between">
        <span className="text-base font-bold text-foreground">{entry.symbol}</span>
        {conviction.label !== "Pending" && (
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
   Verdict Hero (Top of Detail Panel)
   ================================================================ */

function VerdictHero({ entry, onDelete }: { entry: AnalysisEntry; onDelete: () => void }) {
  const conviction = getConviction(entry.convictionRating);
  const rr = rewardToRisk(entry);

  return (
    <div
      className={cn(
        "rounded-2xl border p-6 bg-gradient-to-br transition-all duration-500 animate-fade-up",
        conviction.gradient,
        conviction.glow,
        "border-border"
      )}
    >
      {/* Conviction + Symbol */}
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1",
                conviction.bg,
                conviction.text,
                conviction.ring
              )}
            >
              <TrendingUp className="h-4 w-4" />
              {conviction.label}
            </span>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              {entry.symbol}
            </h2>
          </div>
          {entry.companyName && (
            <p className="text-sm text-muted-foreground">
              {entry.companyName}
              {entry.instrumentIdentity?.sector && ` · ${entry.instrumentIdentity.sector}`}
              {entry.instrumentIdentity?.industry && ` · ${entry.instrumentIdentity.industry}`}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <FreshnessIndicator timestamp={entry.createdAt} maxAgeSeconds={14400} />
          {entry.confidence && (
            <span className="text-[11px] text-muted-foreground">
              {entry.confidence} confidence
            </span>
          )}
          {entry.timeHorizon && (
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              {entry.timeHorizon}
            </span>
          )}
        </div>
      </div>

      {/* Research Manager verdict */}
      {entry.debateSummary && (
        <p className="mt-4 text-sm leading-relaxed text-foreground/80 italic">
          &ldquo;{entry.debateSummary}&rdquo;
        </p>
      )}

      {/* Trade levels */}
      <div className="mt-5 grid grid-cols-4 gap-3">
        {[
          { label: "Entry", value: formatCurrency(entry.entryPrice), color: "text-foreground" },
          { label: "Stop", value: formatCurrency(entry.stopPrice), color: "text-loss" },
          { label: "Target", value: formatCurrency(entry.targetPrice), color: "text-profit" },
          { label: "R:R", value: rr ? `${rr}:1` : "—", color: "text-accent" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-border/50 bg-card/50 px-3 py-2 text-center"
          >
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              {item.label}
            </div>
            <div className={cn("mt-0.5 text-sm font-bold tabular-nums", item.color)}>
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Instrument identity chips */}
      {entry.instrumentIdentity && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {entry.instrumentIdentity.exchange && (
            <span className="rounded-md bg-muted/50 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {entry.instrumentIdentity.exchange}
            </span>
          )}
          {entry.instrumentIdentity.marketCap && (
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
          {/* Delete button */}
          {entry.status !== "APPROVED" && (
            <button
              onClick={onDelete}
              className="ml-auto rounded-md px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-loss/10 hover:text-loss"
              title="Delete analysis"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Delete button fallback when no identity chips */}
      {!entry.instrumentIdentity && entry.status !== "APPROVED" && (
        <div className="mt-4">
          <button
            onClick={onDelete}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-loss/10 hover:text-loss"
            title="Delete analysis"
          >
            <Trash2 className="h-3 w-3" /> Delete
          </button>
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
        <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-violet-500" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-violet-500">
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

      {/* Risk cards */}
      <div className="grid gap-3 sm:grid-cols-3 stagger-children">
        {perspectives.map(({ key, data, icon: Icon, color, bgColor, borderColor, label }) => (
          <div key={key} className={cn("rounded-xl border p-3.5 space-y-2", borderColor, bgColor)}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Icon className={cn("h-3.5 w-3.5", color)} />
                <span className={cn("text-xs font-bold uppercase tracking-wide", color)}>
                  {label}
                </span>
              </div>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-bold uppercase",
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
            <p className="text-xs leading-relaxed text-foreground/70">{data!.reasoning}</p>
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
 * So we show only the 6 real agent phases here.
 */
const LIVE_PHASES = PHASES.filter((p) => p.key !== "lessons");

function LiveAnalysisPanel({ symbol }: { symbol: string }) {
  const [simulatedPhase, setSimulatedPhase] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Simulate phase progression while waiting for the agent
  // 6 phases: ~15s each for the 4 analysts, ~20s for debate, ~20s for risk
  useEffect(() => {
    setSimulatedPhase(0);
    setElapsedSeconds(0);

    // Phase completion timings (cumulative ms)
    const timings = [0, 12000, 24000, 36000, 48000, 70000, 95000];
    const timers: NodeJS.Timeout[] = [];

    timings.forEach((ms, i) => {
      if (i > 0) {
        timers.push(setTimeout(() => setSimulatedPhase(i), ms));
      }
    });

    // Elapsed timer
    const ticker = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(ticker);
    };
  }, [symbol]);

  const totalPhases = LIVE_PHASES.length;
  const completedCount = Math.min(simulatedPhase, totalPhases);
  const allSimulatedDone = completedCount >= totalPhases;
  const progressPct = (completedCount / totalPhases) * 100;

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Running hero */}
      <div className="rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/5 to-transparent p-6 text-center space-y-3">
        <div className="inline-flex rounded-full bg-accent/10 p-4">
          {allSimulatedDone ? (
            <CheckCircle2 className="h-8 w-8 text-accent" />
          ) : (
            <Loader2 className="h-8 w-8 text-accent animate-spin" />
          )}
        </div>
        <h2 className="text-xl font-bold text-foreground">
          {allSimulatedDone ? `Finalizing ${symbol}` : `Analyzing ${symbol}`}
        </h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {allSimulatedDone
            ? "All phases complete. The agent is composing the final proposal with conviction rating..."
            : "Your AI investment committee is running the full 6-phase analysis pipeline."}
        </p>

        {/* Progress bar + elapsed */}
        <div className="mx-auto max-w-xs space-y-1.5 pt-1">
          <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-accent transition-all duration-700 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
            <span>{completedCount}/{totalPhases} phases</span>
            <span>{formatElapsed(elapsedSeconds)}</span>
          </div>
        </div>
      </div>

      {/* Pipeline steps */}
      <div className="space-y-2">
        {LIVE_PHASES.map((phase, i) => {
          const Icon = phase.icon;
          const isComplete = i < simulatedPhase;
          const isCurrent = i === simulatedPhase && !allSimulatedDone;

          return (
            <div
              key={phase.key}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-4 py-3 transition-all duration-500",
                isComplete
                  ? cn("border-transparent", phase.bgColor + "/5")
                  : isCurrent
                    ? "border-accent/30 bg-accent/5"
                    : "border-transparent opacity-30"
              )}
            >
              <div
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all",
                  isComplete
                    ? cn(phase.bgColor + "/15")
                    : isCurrent
                      ? "bg-accent/10"
                      : "bg-muted/30"
                )}
              >
                {isComplete ? (
                  <CheckCircle2 className={cn("h-4 w-4", phase.color)} />
                ) : isCurrent ? (
                  <Loader2 className="h-4 w-4 text-accent animate-spin" />
                ) : (
                  <Icon className="h-4 w-4 text-muted-foreground/30" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div
                  className={cn(
                    "text-sm font-medium transition-colors",
                    isComplete
                      ? phase.color
                      : isCurrent
                        ? "text-foreground"
                        : "text-muted-foreground/40"
                  )}
                >
                  {phase.label}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {isComplete ? (
                    <span className="flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      Complete
                    </span>
                  ) : isCurrent ? (
                    <span className="text-accent">Analyzing...</span>
                  ) : (
                    phase.description
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* All done, waiting for proposal creation */}
      {allSimulatedDone && (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-accent/20 bg-accent/5 px-4 py-3 text-sm">
          <Loader2 className="h-4 w-4 text-accent animate-spin" />
          <span className="text-muted-foreground">
            Writing proposal with conviction rating and trade parameters...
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
  return (
    <div className="space-y-8">
      <EmptyState
        icon={Microscope}
        title="Your AI Investment Committee"
        description="Each candidate goes through a rigorous 6-phase analysis pipeline — four independent analysts, an adversarial debate, and a risk panel — before receiving a conviction rating."
        mood="info"
      />

      <GettingStartedSteps
        steps={[
          { label: "Technical", description: "Charts, RS, volume" },
          { label: "Fundamental", description: "Earnings, margins" },
          { label: "Sentiment", description: "Options flow, P/C" },
          { label: "News", description: "Catalysts, filings" },
          { label: "Debate", description: "Bull vs Bear" },
          { label: "Risk Panel", description: "3-way verdict" },
          { label: "Decision", description: "Conviction rating" },
        ]}
        currentStep={0}
      />

      <div className="mx-auto max-w-md text-center space-y-3">
        <p className="text-sm text-muted-foreground">
          Type a ticker symbol above to run your first analysis, or let the daily
          scan find candidates automatically.
        </p>
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <ArrowRight className="h-3 w-3" />
          <span>Analyses also run automatically from</span>
          <a href="/discover" className="font-medium text-accent hover:underline">Discovery scans</a>
        </div>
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
  const { data, isLoading, mutate } = useProposals({ limit: 50 });
  const { trigger: triggerAnalysis, isMutating: isTriggering } = useTriggerAnalysis();
  const { data: runsData } = useAnalysisRuns();

  const proposals = useMemo(
    () => (data?.proposals ?? []) as unknown as AnalysisEntry[],
    [data]
  );

  // Filter and sort — analyzed first, then by date
  const analyses = useMemo(() => {
    const sorted = [...proposals].sort((a, b) => {
      const aHas = hasAnyAnalysis(a);
      const bHas = hasAnyAnalysis(b);
      if (aHas !== bHas) return aHas ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }, [proposals]);

  // Selection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<PhaseKey | null>(null);
  const [runningSymbol, setRunningSymbol] = useState<string | null>(null);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; symbol: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Auto-select from URL params or first item
  useEffect(() => {
    const urlSymbol = searchParams.get("symbol");
    if (urlSymbol && analyses.length > 0) {
      const match = analyses.find((a) => a.symbol === urlSymbol.toUpperCase());
      if (match) setSelectedId(match.proposalId);
    } else if (!selectedId && analyses.length > 0) {
      const firstWithAnalysis = analyses.find(hasAnyAnalysis);
      if (firstWithAnalysis) setSelectedId(firstWithAnalysis.proposalId);
    }
  }, [analyses, searchParams, selectedId]);

  // Track running analyses
  useEffect(() => {
    const activeRun = runsData?.runs?.find((r: AnalysisRun) => r.status === "RUNNING");
    if (activeRun) {
      setRunningSymbol(activeRun.symbol);
    } else if (runningSymbol && !isTriggering) {
      // Analysis just completed — refresh proposals
      setRunningSymbol(null);
      mutate();
    }
  }, [runsData, isTriggering, runningSymbol, mutate]);

  const selected = analyses.find((a) => a.proposalId === selectedId) ?? null;

  // Trigger handler
  const handleTriggerAnalysis = useCallback(
    async (symbol: string) => {
      try {
        setRunningSymbol(symbol);
        await triggerAnalysis({ symbol });
        // Start polling for completion — the SWR hook handles this
      } catch (err) {
        console.error("Analysis trigger failed:", err);
        setRunningSymbol(null);
      }
    },
    [triggerAnalysis]
  );

  // Delete handler
  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/proposals/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Analysis deleted", { description: `${deleteTarget.symbol} removed` });
        if (selectedId === deleteTarget.id) {
          setSelectedId(null);
          setActivePhase(null);
        }
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error("Delete failed", { description: data.error ?? "Unknown error" });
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
        const idx = analyses.findIndex((a) => a.proposalId === selectedId);
        if (e.key === "ArrowDown" && idx < analyses.length - 1) {
          e.preventDefault();
          setSelectedId(analyses[idx + 1].proposalId);
          setActivePhase(null);
        } else if (e.key === "ArrowUp" && idx > 0) {
          e.preventDefault();
          setSelectedId(analyses[idx - 1].proposalId);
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
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Analysis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your AI investment committee
        </p>
      </div>

      {/* Master/Detail Grid */}
      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* ── Left Panel: Command Bar + List ───────────── */}
        <div className="space-y-3 lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto lg:pr-1">
          {/* Command bar */}
          <AnalysisCommandBar
            proposals={proposals}
            runningSymbol={runningSymbol}
            onTrigger={handleTriggerAnalysis}
          />

          {/* Analysis list */}
          {analyses.length > 0 ? (
            <div className="space-y-2 stagger-children">
              {analyses.map((entry) => (
                <AnalysisListItem
                  key={entry.proposalId}
                  entry={entry}
                  isActive={selectedId === entry.proposalId}
                  onClick={() => {
                    setSelectedId(entry.proposalId);
                    setActivePhase(null);
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No proposals yet
            </div>
          )}
        </div>

        {/* ── Right Panel: Detail View ─────────────────── */}
        <div className="min-w-0 space-y-5">
          {/* Running analysis — live experience */}
          {runningSymbol && !selected ? (
            <LiveAnalysisPanel symbol={runningSymbol} />
          ) : selected ? (
            <>
              {/* Verdict Hero */}
              <VerdictHero
                entry={selected}
                onDelete={() => setDeleteTarget({ id: selected.proposalId, symbol: selected.symbol })}
              />

              {/* Pipeline Journey */}
              {hasAnyAnalysis(selected) && (
                <PipelineJourney
                  entry={selected}
                  activePhase={activePhase}
                  onSelectPhase={setActivePhase}
                />
              )}

              {/* Phase Detail (below stepper, one at a time) */}
              {activePhase && hasAnyAnalysis(selected) && (
                <Card className="p-5">
                  <PhaseDetail entry={selected} phase={activePhase} />
                </Card>
              )}

              {/* Prompt to select a phase if none selected */}
              {!activePhase && hasAnyAnalysis(selected) && (
                <div className="rounded-xl border border-border/50 bg-muted/10 p-4 text-center text-sm text-muted-foreground">
                  <Sparkles className="h-4 w-4 inline-block mr-1.5 text-accent" />
                  Click any phase in the pipeline above to read the analyst&apos;s report
                </div>
              )}

              {/* No analysis data */}
              {!hasAnyAnalysis(selected) && (
                <Card className="p-6 text-center space-y-3">
                  <Brain className="h-8 w-8 text-muted-foreground mx-auto" />
                  <p className="text-sm text-muted-foreground">
                    No multi-perspective analysis available for this proposal.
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
            </>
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
              Delete the analysis for <strong>{deleteTarget?.symbol}</strong>?
              This removes the proposal and all its analysis data. This cannot be undone.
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
