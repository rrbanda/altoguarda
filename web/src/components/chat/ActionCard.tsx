"use client";

import { useState } from "react";
import { Zap, TrendingUp, Shield, Wrench, Percent, Check, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { STRATEGY_TEMPLATES, type StrategyTemplate } from "@/lib/strategy-templates";
import Link from "next/link";

const ICONS = { Zap, TrendingUp, Shield, Wrench, Percent } as const;

/* ── Strategy Select Card ─────────────────────────────── */

export function StrategySelectCard({
  onSelect,
}: {
  onSelect?: (template: StrategyTemplate) => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);

  function handleSelect(template: StrategyTemplate) {
    if (selected) return;
    setSelected(template.id);
    onSelect?.(template);
  }

  return (
    <div className="my-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {STRATEGY_TEMPLATES.map((t) => {
          const Icon = ICONS[t.icon];
          const isSelected = selected === t.id;
          return (
            <button
              key={t.id}
              type="button"
              disabled={selected !== null}
              onClick={() => handleSelect(t)}
              className={cn(
                "group relative flex flex-col items-start rounded-xl border p-4 text-left transition-all",
                isSelected
                  ? "border-accent bg-accent/5"
                  : "border-border bg-card hover:border-accent/40 hover:bg-muted/50",
                selected !== null && !isSelected &&
                  "cursor-not-allowed opacity-50",
              )}
            >
              <div className="mb-2 flex w-full items-center justify-between">
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg",
                    isSelected
                      ? "bg-accent/20 text-accent"
                      : "bg-muted text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                {isSelected && (
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-accent">
                    <Check className="h-3 w-3 text-accent-foreground" />
                  </div>
                )}
                {t.id === "MOMENTUM_BREAKOUT" && !selected && (
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                    Popular
                  </span>
                )}
              </div>
              <div className="mb-1 text-sm font-semibold text-foreground">
                {t.name}
              </div>
              <div className="text-xs leading-relaxed text-muted-foreground">
                {t.tagline}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Symbol Suggest Card ──────────────────────────────── */

export function SymbolSuggestCard({
  symbols,
  onConfirm,
}: {
  symbols: string[];
  onConfirm?: (selected: string[]) => void;
}) {
  const [toggled, setToggled] = useState<Set<string>>(new Set(symbols));
  const [confirmed, setConfirmed] = useState(false);

  function toggle(sym: string) {
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) next.delete(sym);
      else next.add(sym);
      return next;
    });
  }

  function handleConfirm() {
    const selected = Array.from(toggled);
    if (selected.length === 0) return;
    setConfirmed(true);
    onConfirm?.(selected);
  }

  if (confirmed) {
    return (
      <div className="my-2 rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm">
        <div className="flex items-center gap-2 text-accent">
          <Check className="h-4 w-4" />
          <span className="font-medium">
            {toggled.size} symbol{toggled.size !== 1 ? "s" : ""} sent to agent
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="my-2 rounded-xl border border-border bg-card p-4 text-sm">
      <div className="mb-3 text-xs font-medium text-muted-foreground">
        Suggested symbols — tap to toggle
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        {symbols.map((sym) => (
          <button
            key={sym}
            type="button"
            onClick={() => toggle(sym)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              toggled.has(sym)
                ? "border-accent bg-accent/10 text-accent"
                : "border-border bg-muted/50 text-muted-foreground hover:border-accent/40",
            )}
          >
            {sym}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={toggled.size === 0}
        onClick={handleConfirm}
        className="rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/90 disabled:opacity-50"
      >
        {`Confirm ${toggled.size} symbol${toggled.size !== 1 ? "s" : ""}`}
      </button>
    </div>
  );
}

/* ── Setup Complete Card ──────────────────────────────── */

export function SetupCompleteCard({
  strategyName,
  symbolCount,
  onScanRequest,
}: {
  strategyName: string;
  symbolCount: number;
  onScanRequest?: () => void;
}) {
  return (
    <div className="my-2 rounded-xl border border-accent/30 bg-accent/5 p-4 text-sm">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent">
          <Check className="h-3.5 w-3.5 text-accent-foreground" />
        </div>
        <span className="font-semibold text-foreground">Strategy configured</span>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        {strategyName} with {symbolCount} symbol{symbolCount !== 1 ? "s" : ""}. You can change this
        anytime in Settings.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onScanRequest}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent/90"
        >
          Start Scanning
          <ArrowRight className="h-3 w-3" />
        </button>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
        >
          Settings
        </Link>
      </div>
    </div>
  );
}

/* ── Dispatcher for data-part rendering ───────────────── */

export interface ActionCardData {
  cardType: "strategy-select" | "symbol-suggest" | "setup-complete";
  symbols?: string[];
  strategyName?: string;
  symbolCount?: number;
}

export function ActionCard({
  card,
  onSendMessage,
}: {
  card: ActionCardData;
  onSendMessage?: (text: string) => void;
}) {
  if (card.cardType === "strategy-select") {
    return (
      <StrategySelectCard
        onSelect={(t) =>
          onSendMessage?.(
            `I want to use the ${t.name} strategy. Set it up with the recommended risk settings.`,
          )
        }
      />
    );
  }
  if (card.cardType === "symbol-suggest" && card.symbols) {
    return (
      <SymbolSuggestCard
        symbols={card.symbols}
        onConfirm={(selected) =>
          onSendMessage?.(
            `Set my trading plan symbols to: ${selected.join(", ")}.`,
          )
        }
      />
    );
  }
  if (card.cardType === "setup-complete") {
    return (
      <SetupCompleteCard
        strategyName={card.strategyName ?? "Custom"}
        symbolCount={card.symbolCount ?? 0}
        onScanRequest={() =>
          onSendMessage?.("Scan the market for swing trade setups.")
        }
      />
    );
  }
  return null;
}
