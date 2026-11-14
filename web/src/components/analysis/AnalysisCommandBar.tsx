"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Search,
  Loader2,
  StopCircle,
  ListPlus,
  TrendingUp,
  TrendingDown,
  Clock,
  Zap,
  AlertTriangle,
} from "lucide-react";
import useSWR from "swr";
import { cn, formatCurrency, formatPct } from "@/lib/utils";
import { fetcher } from "@/lib/api/fetcher";
import { getConviction } from "./conviction";
import { LIVE_PHASES, type AnalysisEntry } from "./phases";

const ESTIMATED_MINUTES = Math.ceil(
  LIVE_PHASES.reduce((s, p) => s + p.estimatedDurationSec, 0) / 60
);

function parseMultipleSymbols(raw: string): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0 && s.length <= 10 && /^[A-Z.]+$/.test(s));
}

function formatVolume(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`;
  return v.toString();
}

interface QuoteData {
  symbol: string;
  last: number;
  change: number;
  changePct: number;
  volume: number;
  bid?: number;
  ask?: number;
}

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function QuotePreview({ symbol }: { symbol: string }) {
  const { data: quote, isLoading } = useSWR<QuoteData>(
    symbol.length >= 1 ? `/api/quotes/${symbol}` : null,
    fetcher,
    { dedupingInterval: 5000, revalidateOnFocus: false, onErrorRetry: () => {} }
  );

  if (isLoading) {
    return (
      <div className="cmd-quote-preview cmd-quote-preview--loading">
        <Loader2 className="h-3.5 w-3.5 text-muted-foreground animate-spin" />
        <span className="text-xs text-muted-foreground">Loading {symbol}…</span>
      </div>
    );
  }

  if (!quote || !quote.last) return null;

  const isGain = quote.changePct >= 0;

  return (
    <div
      className={cn(
        "cmd-quote-preview",
        isGain ? "cmd-quote-preview--gain" : "cmd-quote-preview--loss"
      )}
    >
      <div className="cmd-quote-preview__left">
        <span className="cmd-quote-preview__symbol">{quote.symbol}</span>
        <span className="cmd-quote-preview__price">{formatCurrency(quote.last)}</span>
      </div>
      <div className="cmd-quote-preview__right">
        <span
          className={cn(
            "cmd-quote-preview__change",
            isGain ? "text-profit" : "text-loss"
          )}
        >
          {isGain ? (
            <TrendingUp className="h-3 w-3 inline mr-0.5" />
          ) : (
            <TrendingDown className="h-3 w-3 inline mr-0.5" />
          )}
          {isGain ? "+" : ""}
          {formatPct(quote.changePct)}
        </span>
        {quote.volume > 0 && (
          <span className="cmd-quote-preview__vol">
            Vol {formatVolume(quote.volume)}
          </span>
        )}
      </div>
    </div>
  );
}

export interface DiscoverPick {
  symbol: string;
  companyName?: string;
  score?: number;
  sector?: string;
}

export function AnalysisCommandBar({
  proposals,
  runningSymbol,
  onTrigger,
  onQueueMultiple,
  onCancel,
  size = "default",
  autoFocus = false,
  showRecents = true,
  queueCount = 0,
  discoverPicks,
  pipelineOnly = false,
  strategyName,
}: {
  proposals: AnalysisEntry[];
  runningSymbol: string | null;
  onTrigger: (symbol: string) => void;
  onQueueMultiple?: (symbols: string[]) => void;
  onCancel?: () => void;
  size?: "default" | "lg";
  autoFocus?: boolean;
  showRecents?: boolean;
  queueCount?: number;
  discoverPicks?: DiscoverPick[];
  pipelineOnly?: boolean;
  strategyName?: string;
}) {
  const [input, setInput] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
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

  const parsedSymbols = useMemo(() => parseMultipleSymbols(input), [input]);
  const isMulti = parsedSymbols.length > 1;
  const singleSymbol = !isMulti && parsedSymbols.length === 1 ? parsedSymbols[0] : null;
  const debouncedSymbol = useDebounced(singleSymbol ?? "", 300);

  const pipelineSymbols = useMemo(() => {
    if (!pipelineOnly || !discoverPicks) return null;
    return new Set(discoverPicks.map((p) => p.symbol.toUpperCase()));
  }, [pipelineOnly, discoverPicks]);

  const offStrategyWarning = useMemo(() => {
    if (!pipelineOnly || !pipelineSymbols || !singleSymbol) return null;
    if (pipelineSymbols.has(singleSymbol)) return null;
    return `${singleSymbol} is not in your ${strategyName ?? "strategy"} pipeline`;
  }, [pipelineOnly, pipelineSymbols, singleSymbol, strategyName]);

  const convictionMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of proposals) {
      if (p.convictionRating && !map.has(p.symbol)) {
        map.set(p.symbol, p.convictionRating);
      }
    }
    return map;
  }, [proposals]);

  const suggestions = useMemo(() => {
    if (!input.trim() || isMulti) return [];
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
      .slice(0, 6)
      .map((p) => ({
        symbol: p.symbol,
        name: p.companyName ?? p.instrumentIdentity?.companyName ?? "",
        sector: p.instrumentIdentity?.sector ?? "",
        conviction: p.convictionRating,
      }));
  }, [input, proposals, isMulti]);

  const saveRecent = useCallback(
    (symbols: string[]) => {
      const updated = [
        ...symbols,
        ...recentSymbols.filter((s) => !symbols.includes(s)),
      ].slice(0, 8);
      setRecentSymbols(updated);
      try {
        localStorage.setItem("analysis_recent", JSON.stringify(updated));
      } catch {
        /* ignore */
      }
    },
    [recentSymbols]
  );

  function handleSubmit() {
    if (!input.trim()) return;

    if (isMulti && onQueueMultiple) {
      onQueueMultiple(parsedSymbols);
      setInput("");
      setShowSuggestions(false);
      saveRecent(parsedSymbols);
      return;
    }

    const symbol = parsedSymbols[0];
    if (!symbol) return;
    onTrigger(symbol);
    setInput("");
    setShowSuggestions(false);
    saveRecent([symbol]);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" && showSuggestions && suggestions.length > 0) {
      e.preventDefault();
      setFocusedIndex((i) => Math.min(i + 1, suggestions.length - 1));
      return;
    }
    if (e.key === "ArrowUp" && showSuggestions && suggestions.length > 0) {
      e.preventDefault();
      setFocusedIndex((i) => Math.max(i - 1, -1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (focusedIndex >= 0 && suggestions[focusedIndex] && showSuggestions && !isMulti) {
        const s = suggestions[focusedIndex].symbol;
        setInput(s);
        setShowSuggestions(false);
        setFocusedIndex(-1);
        setTimeout(() => onTrigger(s), 0);
      } else if (suggestions.length > 0 && showSuggestions && !isMulti && focusedIndex === -1) {
        setInput(suggestions[0].symbol);
        setShowSuggestions(false);
      } else {
        handleSubmit();
      }
    }
    if (e.key === "Escape") {
      setShowSuggestions(false);
      setFocusedIndex(-1);
    }
  }

  useEffect(() => {
    setFocusedIndex(-1);
  }, [input]);

  const isRunning = !!runningSymbol;
  const isLg = size === "lg";

  useEffect(() => {
    if (autoFocus && inputRef.current && !isRunning) {
      inputRef.current.focus();
    }
  }, [autoFocus, isRunning]);

  const timeEstimate = isMulti
    ? `~${parsedSymbols.length * ESTIMATED_MINUTES} min`
    : `~${ESTIMATED_MINUTES} min`;

  return (
    <div className="cmd-bar">
      {/* Main input row */}
      <div
        className={cn(
          "analysis-command-input",
          isLg && "analysis-command-input--lg",
          isRunning && "analysis-command-input--running"
        )}
      >
        {isRunning ? (
          <Loader2
            className={cn(
              "text-accent animate-spin shrink-0",
              isLg ? "h-5 w-5" : "h-4 w-4"
            )}
          />
        ) : (
          <Search
            className={cn(
              "text-muted-foreground shrink-0",
              isLg ? "h-5 w-5" : "h-4 w-4"
            )}
          />
        )}
        <input
          id="analysis-ticker-input"
          ref={inputRef}
          type="text"
          value={isRunning ? `Analyzing ${runningSymbol}…` : input}
          onChange={(e) => {
            setInput(e.target.value);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
          onKeyDown={handleKeyDown}
          disabled={isRunning}
          placeholder={
            queueCount > 0
              ? `Add more tickers (${queueCount} queued)`
              : "Ticker or multiple — NVDA, AAPL, MSFT"
          }
          aria-label="Ticker symbol"
          className={cn(
            "flex-1 bg-transparent text-foreground placeholder:text-muted-foreground outline-none disabled:opacity-60",
            isLg ? "text-base" : "text-sm"
          )}
        />

        {/* Time estimate */}
        {!isRunning && input.trim() && (
          <span className="cmd-time-est">
            <Clock className="h-2.5 w-2.5" />
            {timeEstimate}
          </span>
        )}

        {/* Action button */}
        {isRunning && onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-500 transition-all hover:bg-red-500/20 tap-scale"
          >
            <StopCircle className="h-3 w-3" />
            Stop
          </button>
        ) : isMulti && onQueueMultiple ? (
          <button
            type="button"
            onClick={handleSubmit}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg font-semibold transition-all tap-scale shrink-0",
              isLg ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs",
              "bg-accent text-white hover:opacity-90"
            )}
          >
            <ListPlus className="h-3.5 w-3.5" />
            Queue {parsedSymbols.length}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isRunning || !input.trim()}
            className={cn(
              "rounded-lg font-semibold transition-all tap-scale shrink-0",
              isLg ? "px-4 py-2 text-sm" : "px-3 py-1 text-xs",
              isRunning || !input.trim()
                ? "bg-muted text-muted-foreground cursor-not-allowed"
                : "bg-foreground text-background hover:opacity-90"
            )}
          >
            Analyze
          </button>
        )}
      </div>

      {/* Live quote preview */}
      {!isRunning && debouncedSymbol && debouncedSymbol.length >= 1 && !isMulti && (
        <QuotePreview symbol={debouncedSymbol} />
      )}

      {/* Off-strategy warning */}
      {offStrategyWarning && !isRunning && (
        <div className="cmd-off-strategy-warn">
          <AlertTriangle className="h-3 w-3 text-amber-500 shrink-0" />
          <span className="text-[11px] text-amber-500">{offStrategyWarning}</span>
          <span className="text-[10px] text-muted-foreground">— Analyze anyway</span>
        </div>
      )}

      {/* Multi-ticker preview chips */}
      {isMulti && !isRunning && (
        <div className="cmd-multi-chips">
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Will queue
          </span>
          {parsedSymbols.map((s) => (
            <span key={s} className="cmd-multi-chip">
              {s}
            </span>
          ))}
        </div>
      )}

      {/* Rich suggestion dropdown */}
      {showSuggestions && suggestions.length > 0 && !isRunning && !isMulti && (
        <div className="cmd-suggestions" role="listbox">
          {suggestions.map((s, i) => {
            const conv = getConviction(s.conviction);
            const isFocused = i === focusedIndex;
            return (
              <button
                key={s.symbol}
                type="button"
                role="option"
                aria-selected={isFocused}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setFocusedIndex(i)}
                onClick={() => {
                  setInput(s.symbol);
                  setShowSuggestions(false);
                  setFocusedIndex(-1);
                  setTimeout(() => onTrigger(s.symbol), 0);
                }}
                className={cn(
                  "cmd-suggestion-row",
                  isFocused && "cmd-suggestion-row--focused"
                )}
              >
                <span className="cmd-suggestion-row__symbol">{s.symbol}</span>
                <span className="cmd-suggestion-row__name">{s.name}</span>
                {s.conviction && (
                  <span
                    className={cn("cmd-suggestion-row__conviction", conv.text)}
                  >
                    {conv.label}
                  </span>
                )}
                {s.sector && (
                  <span className="cmd-suggestion-row__sector">{s.sector}</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Recent with conviction badges */}
      {showRecents && !isRunning && recentSymbols.length > 0 && !input && (
        <div className="cmd-recents">
          <span className="cmd-recents__label">Recent</span>
          {recentSymbols.map((s) => {
            const rating = convictionMap.get(s);
            const conv = getConviction(rating);
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setInput(s);
                  onTrigger(s);
                }}
                className="cmd-recent-chip tap-scale"
              >
                {rating && (
                  <span
                    className="cmd-recent-chip__dot"
                    style={{
                      background:
                        rating === "STRONG_BUY"
                          ? "#10b981"
                          : rating === "BUY"
                            ? "#34d399"
                            : rating === "HOLD"
                              ? "#f59e0b"
                              : rating === "STRONG_SELL"
                                ? "#ef4444"
                                : rating === "SELL"
                                  ? "#f97316"
                                  : "#94a3b8",
                    }}
                  />
                )}
                {s}
                {rating && (
                  <span className={cn("cmd-recent-chip__label", conv.text)}>
                    {conv.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Pipeline candidates — always visible in manual mode */}
      {!isRunning && discoverPicks && discoverPicks.length > 0 && (
        <div className="cmd-discover-picks">
          <span className="cmd-discover-picks__label">
            <Zap className="h-3 w-3 text-accent" />
            {pipelineOnly ? "Pipeline candidates" : "From Discover"}
            {strategyName && (
              <span className="text-muted-foreground/60"> · {strategyName}</span>
            )}
          </span>
          <div className="cmd-discover-picks__list">
            {discoverPicks.slice(0, 8).map((pick) => (
              <button
                key={pick.symbol}
                type="button"
                onClick={() => {
                  setInput(pick.symbol);
                  onTrigger(pick.symbol);
                }}
                className="cmd-discover-chip tap-scale"
              >
                <span className="cmd-discover-chip__symbol">{pick.symbol}</span>
                {pick.score != null && (
                  <span className="cmd-discover-chip__score">{pick.score}</span>
                )}
              </button>
            ))}
            {discoverPicks.length > 8 && onQueueMultiple && (
              <button
                type="button"
                onClick={() =>
                  onQueueMultiple(discoverPicks.map((p) => p.symbol))
                }
                className="cmd-discover-chip cmd-discover-chip--all tap-scale"
              >
                Queue all {discoverPicks.length}
              </button>
            )}
          </div>
        </div>
      )}

      {/* No pipeline empty hint */}
      {!isRunning && pipelineOnly && (!discoverPicks || discoverPicks.length === 0) && !input && (
        <div className="cmd-discover-picks">
          <span className="cmd-discover-picks__label">
            <Zap className="h-3 w-3 text-muted-foreground/40" />
            <span className="text-muted-foreground/50">No pipeline candidates yet — run a Discover scan first</span>
          </span>
        </div>
      )}

      {/* Keyboard shortcut hints */}
      {isLg && !isRunning && !input && (
        <div className="cmd-shortcuts">
          <span><kbd>/</kbd> focus</span>
          <span><kbd>Enter</kbd> analyze</span>
          <span><kbd>,</kbd> multi-queue</span>
          <span><kbd>Esc</kbd> dismiss</span>
        </div>
      )}
    </div>
  );
}
