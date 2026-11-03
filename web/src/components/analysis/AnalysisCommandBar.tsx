"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { Search, Loader2, StopCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnalysisEntry } from "./phases";

export function AnalysisCommandBar({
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
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem("analysis_recent");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const suggestions = useMemo(() => {
    if (!input.trim()) return [];
    const q = input.toUpperCase();
    const seen = new Set<string>();
    return proposals
      .filter((p) => {
        const match =
          p.symbol.includes(q) ||
          (p.companyName && p.companyName.toUpperCase().includes(q)) ||
          (p.instrumentIdentity?.sector &&
            p.instrumentIdentity.sector.toUpperCase().includes(q));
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
    const updated = [symbol, ...recentSymbols.filter((s) => s !== symbol)].slice(0, 5);
    setRecentSymbols(updated);
    try {
      localStorage.setItem("analysis_recent", JSON.stringify(updated));
    } catch {
      /* ignore */
    }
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
    if (e.key === "Escape") setShowSuggestions(false);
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
          <Loader2
            className={cn(
              "text-accent animate-spin shrink-0",
              size === "lg" ? "h-5 w-5" : "h-4 w-4"
            )}
          />
        ) : (
          <Search
            className={cn(
              "text-muted-foreground shrink-0",
              size === "lg" ? "h-5 w-5" : "h-4 w-4"
            )}
          />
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
                setTimeout(() => onTrigger(s.symbol), 0);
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
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Recent
          </span>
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
