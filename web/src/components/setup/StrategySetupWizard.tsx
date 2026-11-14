"use client";

import { useState, useCallback, useRef } from "react";
import { mutate as globalMutate } from "swr";
import {
  Zap,
  TrendingUp,
  Shield,
  Wrench,
  Percent,
  Briefcase,
  Check,
  X,
  ArrowRight,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Sparkles,
  Bot,
} from "lucide-react";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/utils";
import { GettingStartedSteps } from "@/components/ui/EmptyState";
import {
  STRATEGY_TEMPLATES,
  CUSTOM_TEMPLATE,
  isMechanical,
  type StrategyTemplate,
} from "@/lib/strategy-templates";
import type { ExperienceLevel, RiskAppetite, TradingGoal } from "@/lib/trader-profile";

const ICONS: Record<string, typeof Zap> = { Zap, TrendingUp, Shield, Wrench, Percent };

const SETUP_COLORS: Record<string, string> = {
  VCP: "bg-accent/10 text-accent",
  BREAKOUT: "bg-profit/10 text-profit",
  PULLBACK: "bg-regime-moderate/10 text-regime-moderate",
};

const ALL_TEMPLATES: StrategyTemplate[] = [
  ...STRATEGY_TEMPLATES,
  CUSTOM_TEMPLATE,
];

const SYMBOL_RE = /^[A-Z]{1,5}$/;
const MAX_SYMBOLS = 50;

const STEPS = [
  { label: "Strategy", description: "Pick your playbook" },
  { label: "Universe", description: "Choose your stocks" },
  { label: "Profile", description: "Set risk parameters" },
];

const GOAL_LABELS: Record<TradingGoal, string> = {
  LEARN: "Learn",
  GROW: "Grow Capital",
  INCOME: "Generate Income",
  COMPOUND: "Compound",
};

interface SymbolRationale {
  symbol: string;
  rationale: string;
}

export function StrategySetupWizard() {
  const [step, setStep] = useState(0);
  const [selectedStrategy, setSelectedStrategy] = useState<string | null>(null);
  const [symbols, setSymbols] = useState<string[]>([]);
  const [symbolInput, setSymbolInput] = useState("");
  const [experience, setExperience] = useState<ExperienceLevel>("INTERMEDIATE");
  const [capital, setCapital] = useState("100000");
  const [risk, setRisk] = useState<RiskAppetite>("MODERATE");
  const [goal, setGoal] = useState<TradingGoal>("GROW");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestingUniverse, setSuggestingUniverse] = useState(false);
  const [symbolRationales, setSymbolRationales] = useState<SymbolRationale[]>([]);
  const [universeSource, setUniverseSource] = useState<"agent" | "template">("template");
  const suggestAbortRef = useRef<AbortController | null>(null);

  const selectedTemplate = selectedStrategy
    ? ALL_TEMPLATES.find((t) => t.id === selectedStrategy) ?? null
    : null;

  const isMechanicalStrategy = selectedTemplate ? isMechanical(selectedTemplate.automationLevel) : false;

  const fetchAiUniverse = useCallback(async (strategyId: string) => {
    suggestAbortRef.current?.abort();
    const ac = new AbortController();
    suggestAbortRef.current = ac;
    const timeout = setTimeout(() => ac.abort(), 20_000);
    setSuggestingUniverse(true);

    try {
      const res = await fetch("/api/universe/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ strategy: strategyId }),
        signal: ac.signal,
      });
      if (res.ok && !ac.signal.aborted) {
        const data = await res.json();
        if (data.symbols?.length > 0) {
          setSymbols(data.symbols.map((s: SymbolRationale) => s.symbol));
          setSymbolRationales(data.symbols);
          setUniverseSource(data.source ?? "agent");
        }
      }
    } catch {
      // Silent fallback — template defaults already set
    } finally {
      clearTimeout(timeout);
      setSuggestingUniverse(false);
    }
  }, []);

  const handleSelectStrategy = useCallback(
    (id: string) => {
      setSelectedStrategy(id);
      const tpl = ALL_TEMPLATES.find((t) => t.id === id);
      if (tpl?.suggestedSymbols.length) {
        setSymbols([...tpl.suggestedSymbols]);
      } else {
        setSymbols([]);
      }
      setSymbolRationales([]);
      setUniverseSource("template");
      fetchAiUniverse(id);
    },
    [fetchAiUniverse],
  );

  function addSymbol() {
    const raw = symbolInput.toUpperCase().trim();
    if (!raw) return;
    const parts = raw.split(/[,\s]+/).filter(Boolean);
    const valid = parts.filter(
      (s) => SYMBOL_RE.test(s) && !symbols.includes(s),
    );
    if (valid.length > 0) {
      setSymbols((prev) => [...prev, ...valid].slice(0, MAX_SYMBOLS));
    }
    setSymbolInput("");
  }

  function removeSymbol(sym: string) {
    setSymbols((prev) => prev.filter((s) => s !== sym));
  }

  function resetToDefaults() {
    if (selectedTemplate?.suggestedSymbols.length) {
      setSymbols([...selectedTemplate.suggestedSymbols]);
    }
  }

  async function handleComplete() {
    if (!selectedStrategy) return;
    setSaving(true);
    setError(null);

    const tpl =
      ALL_TEMPLATES.find((t) => t.id === selectedStrategy) ??
      CUSTOM_TEMPLATE;

    try {
      const resp = await fetch("/api/settings/trading-plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strategy: selectedStrategy,
          symbols: isMechanicalStrategy ? [] : symbols,
          riskOverrides: tpl.riskPreset,
          ...(isMechanical(tpl.automationLevel) ? { automationLevel: tpl.automationLevel } : {}),
          traderProfile: {
            experienceLevel: experience,
            capitalAmount: parseFloat(capital) || 100_000,
            riskAppetite: risk,
            tradingGoal: goal,
            completedAt: new Date().toISOString(),
          },
        }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(
          (data as { error?: string }).error || "Failed to save",
        );
      }

      await Promise.all([
        globalMutate("/api/settings/trading-plan"),
        globalMutate("/api/discover/regime-strategy"),
        globalMutate("/api/proposals"),
        globalMutate("/api/profile"),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save your setup",
      );
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-center py-4 px-4 animate-fade-up">
      <div className="w-full max-w-3xl">
        <div className="text-center mb-4">
          <h1 className="text-xl font-bold tracking-tight mb-1">
            Welcome to Altoguarda
          </h1>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Set up your trading strategy to get started. This shapes how the
            entire platform works for you.
          </p>
        </div>

        <GettingStartedSteps steps={STEPS} currentStep={step} />

        <div className="mt-4">
          {step === 0 && (
            <StepStrategy
              selected={selectedStrategy}
              onSelect={handleSelectStrategy}
            />
          )}
          {step === 1 && (
            isMechanicalStrategy ? (
              <StepMechanicalUniverse template={selectedTemplate} />
            ) : (
              <StepUniverse
                symbols={symbols}
                symbolInput={symbolInput}
                onInputChange={setSymbolInput}
                onAdd={addSymbol}
                onRemove={removeSymbol}
                onReset={resetToDefaults}
                hasDefaults={
                  (selectedTemplate?.suggestedSymbols.length ?? 0) > 0
                }
                isLoading={suggestingUniverse}
                rationales={symbolRationales}
                source={universeSource}
                onRefresh={() => selectedStrategy && fetchAiUniverse(selectedStrategy)}
              />
            )
          )}
          {step === 2 && (
            <StepProfile
              experience={experience}
              capital={capital}
              risk={risk}
              goal={goal}
              onExperience={setExperience}
              onCapital={setCapital}
              onRisk={setRisk}
              onGoal={setGoal}
            />
          )}
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-loss/30 bg-loss/5 px-4 py-2 text-sm text-loss">
            {error}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <div>
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="flex items-center gap-1.5 rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted/60 hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
          </div>

          <div>
            {step < 2 ? (
              <button
                type="button"
                onClick={() => setStep(step + 1)}
                disabled={step === 0 && !selectedStrategy}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-medium transition-all",
                  step === 0 && !selectedStrategy
                    ? "cursor-not-allowed bg-muted text-muted-foreground"
                    : "bg-accent text-accent-foreground shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98]",
                )}
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleComplete}
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-accent px-6 py-2.5 text-sm font-medium text-accent-foreground shadow-[var(--shadow-sm)] transition-all hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Complete Setup"
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepStrategy({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="animate-fade-up">
      <h2 className="text-base font-semibold mb-0.5">
        Choose Your Trading Strategy
      </h2>
      <p className="text-xs text-muted-foreground mb-4">
        This determines which setups the system scans for, how candidates are
        scored, and your risk parameters.
      </p>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {ALL_TEMPLATES.map((t) => {
          const isActive = selected === t.id;
          const Icon = ICONS[t.icon] ?? TrendingUp;

          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={cn(
                "group relative flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all",
                isActive
                  ? "border-accent/50 bg-accent/[0.04] shadow-[var(--shadow-sm)]"
                  : "border-border/60 bg-card/80 hover:border-accent/30 hover:bg-accent/[0.02]",
              )}
            >
              <div
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                  isActive ? "bg-accent/15" : "bg-muted/40",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4",
                    isActive ? "text-accent" : "text-muted-foreground",
                  )}
                />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold">{t.name}</div>
                  {isActive && (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-accent shadow-[var(--glow-accent)]">
                      <Check className="h-3 w-3 text-accent-foreground" />
                    </div>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug">
                  {t.tagline}
                </p>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {isMechanical(t.automationLevel) && (
                    <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide bg-accent/10 text-accent">
                      Mechanical
                    </span>
                  )}
                  {t.preferredSetups.map((s) => (
                    <span
                      key={s}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
                        SETUP_COLORS[s] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepUniverse({
  symbols,
  symbolInput,
  onInputChange,
  onAdd,
  onRemove,
  onReset,
  hasDefaults,
  isLoading,
  rationales,
  source,
  onRefresh,
}: {
  symbols: string[];
  symbolInput: string;
  onInputChange: (v: string) => void;
  onAdd: () => void;
  onRemove: (sym: string) => void;
  onReset: () => void;
  hasDefaults: boolean;
  isLoading: boolean;
  rationales: SymbolRationale[];
  source: "agent" | "template";
  onRefresh: () => void;
}) {
  const rationaleMap = new Map(rationales.map((r) => [r.symbol, r.rationale]));

  return (
    <div className="animate-fade-up">
      <h2 className="text-base font-semibold mb-0.5">
        Select Your Trading Universe
      </h2>
      <p className="text-xs text-muted-foreground mb-3">
        Choose the stocks and ETFs you want to trade. These will be prioritized
        in scans and analysis. You can always change this later.
      </p>

      <div className="rounded-xl border border-border/60 bg-card/80 p-4">
        {source === "agent" && !isLoading && (
          <div className="flex items-center gap-1.5 mb-4 text-[11px] text-accent font-medium">
            <Sparkles className="h-3 w-3" />
            <span>AI-curated based on current market conditions</span>
          </div>
        )}

        <div className="flex gap-2 mb-4">
          <input
            type="text"
            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono uppercase placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            placeholder="Add symbols (e.g. AAPL, MSFT)"
            value={symbolInput}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAdd();
              }
            }}
          />
          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:brightness-110 transition-all"
          >
            Add
          </button>
        </div>

        {symbols.length > 0 ? (
          <div className="flex flex-wrap gap-2 mb-3">
            {symbols.map((sym) => {
              const rationale = rationaleMap.get(sym);
              const chip = (
                <span
                  className="inline-flex items-center gap-1 rounded-lg bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent"
                >
                  {sym}
                  <button
                    type="button"
                    onClick={() => onRemove(sym)}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-accent/20 transition-colors"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              );

              return rationale ? (
                <Tooltip key={sym} content={rationale} className="max-w-xs">
                  {chip}
                </Tooltip>
              ) : (
                <span key={sym}>{chip}</span>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground mb-3">
            No symbols added. The scan will use broker movers and strategy
            defaults.
          </p>
        )}

        {isLoading && (
          <div className="flex items-center gap-2 mb-3 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>AI is curating stocks for this strategy...</span>
          </div>
        )}

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{symbols.length} / {MAX_SYMBOLS} symbols</span>
          {hasDefaults && (
            <button
              type="button"
              onClick={onReset}
              className="text-muted-foreground hover:text-foreground font-medium transition-colors"
            >
              Reset to template defaults
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-1 text-accent hover:text-accent/80 font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3 w-3", isLoading && "animate-spin")} />
            Refresh suggestions
          </button>
        </div>
      </div>
    </div>
  );
}

function StepMechanicalUniverse({ template }: { template: StrategyTemplate | null }) {
  return (
    <div className="animate-fade-up">
      <h2 className="text-base font-semibold mb-0.5">
        Agent-Screened Universe
      </h2>
      <p className="text-xs text-muted-foreground mb-3">
        This strategy uses AI to automatically find matching stocks. No manual symbol selection needed.
      </p>

      <div className="rounded-xl border border-accent/30 bg-accent/[0.04] p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15">
            <Bot className="h-5 w-5 text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold mb-1">Hermes will screen the market</div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-3">
              When you run a scan, the AI agent screens the entire market for stocks matching your strategy rules.
              Results appear directly as actionable candidates — no manual pipeline stages.
            </p>

            {template && (
              <div className="rounded-lg border border-border/40 bg-background/50 p-3 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Strategy Rules
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Approach</span>
                  <span className="font-medium text-right max-w-[70%]">{template.scanApproach.split(".")[0]}</span>
                </div>
                {template.riskPreset.maxPositions && (
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Max positions</span>
                    <span className="font-medium">{template.riskPreset.maxPositions}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Automation</span>
                  <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                    MECHANICAL
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepProfile({
  experience,
  capital,
  risk,
  goal,
  onExperience,
  onCapital,
  onRisk,
  onGoal,
}: {
  experience: ExperienceLevel;
  capital: string;
  risk: RiskAppetite;
  goal: TradingGoal;
  onExperience: (v: ExperienceLevel) => void;
  onCapital: (v: string) => void;
  onRisk: (v: RiskAppetite) => void;
  onGoal: (v: TradingGoal) => void;
}) {
  return (
    <div className="animate-fade-up">
      <h2 className="text-base font-semibold mb-0.5">Set Up Your Profile</h2>
      <p className="text-xs text-muted-foreground mb-3">
        Tell us about your experience and risk tolerance so positions are sized
        appropriately.
      </p>

      <div className="rounded-xl border border-border/60 bg-card/80 p-4 space-y-4">
        <div>
          <label className="mb-1.5 block text-xs text-muted-foreground">
            Experience Level
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => onExperience(lvl)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                  experience === lvl
                    ? "border-accent bg-accent/5 text-foreground"
                    : "border-border text-muted-foreground hover:border-accent/40",
                )}
              >
                {lvl === "BEGINNER"
                  ? "Beginner"
                  : lvl === "INTERMEDIATE"
                    ? "Intermediate"
                    : "Advanced"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-muted-foreground">
            Account Capital ($)
          </label>
          <input
            type="number"
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-mono placeholder:text-muted-foreground/50 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            placeholder="100000"
            value={capital}
            onChange={(e) => onCapital(e.target.value)}
            min={0}
            step={1000}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-muted-foreground">
            Risk Appetite
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(["CONSERVATIVE", "MODERATE", "AGGRESSIVE"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRisk(r)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                  risk === r
                    ? "border-accent bg-accent/5 text-foreground"
                    : "border-border text-muted-foreground hover:border-accent/40",
                )}
              >
                {r === "CONSERVATIVE"
                  ? "Conservative"
                  : r === "MODERATE"
                    ? "Moderate"
                    : "Aggressive"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-muted-foreground">
            Trading Goal
          </label>
          <div className="grid gap-2 sm:grid-cols-4">
            {(["LEARN", "GROW", "INCOME", "COMPOUND"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => onGoal(g)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-sm font-medium transition-all",
                  goal === g
                    ? "border-accent bg-accent/5 text-foreground"
                    : "border-border text-muted-foreground hover:border-accent/40",
                )}
              >
                {GOAL_LABELS[g]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
