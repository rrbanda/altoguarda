"use client";

import { useCallback, useState } from "react";
import { ArrowUp, Zap, Circle, Clock, Wallet, X, ArrowUpRight, Brain } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { AskAgentButton } from "@/components/ui/AskAgentButton";

import {
  cn,
  formatCurrency,
  formatPct,
  formatR,
  pnlColor,
  regimeBgColor,
} from "@/lib/utils";
import {
  useTrackedPositions,
  type TrackedPosition,
} from "@/lib/hooks/use-tracked-positions";
import type { StopMethod } from "@/types/trading";
import { toast } from "sonner";
import { LifecycleBreadcrumb } from "@/components/ui/LifecycleBreadcrumb";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = parseFloat(v);
    return Number.isNaN(n) ? 0 : n;
  }
  return 0;
}

function setupBadgeColor(setup: string): string {
  switch (setup) {
    case "VCP":
      return "bg-blue-500/10 text-blue-500";
    case "PULLBACK":
      return "bg-violet-500/10 text-violet-500";
    case "BREAKOUT":
      return "bg-emerald-500/10 text-emerald-500";
    case "PEAD":
      return "bg-amber-500/10 text-amber-500";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function StopIcon({ method }: { method: string }) {
  switch (method as StopMethod) {
    case "TRAILING":
      return (
        <span className="flex items-center gap-1 text-xs text-profit">
          <ArrowUp className="h-3 w-3" />
          TRAILING
        </span>
      );
    case "BREAKEVEN":
      return (
        <span className="flex items-center gap-1 text-xs text-accent">
          <Zap className="h-3 w-3" />
          BREAKEVEN
        </span>
      );
    case "INITIAL":
      return (
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Circle className="h-3 w-3" />
          INITIAL
        </span>
      );
    default:
      return null;
  }
}

function PriceProgressBar({
  stop,
  entry,
  current,
  target,
}: {
  stop: number;
  entry: number;
  current: number;
  target: number;
}) {
  const range = target - stop;
  if (range <= 0) return null;
  const currentPct = Math.max(0, Math.min(100, ((current - stop) / range) * 100));
  const entryPct = Math.max(0, Math.min(100, ((entry - stop) / range) * 100));

  return (
    <div className="space-y-1.5">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted/60">
        <div
          className="absolute top-0 h-full w-0.5 bg-muted-foreground/40 rounded-full"
          style={{ left: `${entryPct}%` }}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out animate-progress",
            current >= entry ? "progress-gradient-profit" : "progress-gradient-loss"
          )}
          style={{ width: `${currentPct}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>Stop {formatCurrency(stop)}</span>
        <span>Target {formatCurrency(target)}</span>
      </div>
    </div>
  );
}

function PositionCard({
  position,
  onClose,
  onTightenStop,
  preferredSetups,
}: {
  position: TrackedPosition;
  onClose: (id: number, symbol: string) => void;
  onTightenStop: (id: number, symbol: string, currentStop: number) => void;
  preferredSetups?: string[];
}) {
  const entry = num(position.avgEntryPrice);
  const current = num(position.currentPrice);
  const stop = num(position.currentStop);
  const target = num(position.targetPrice);
  const initialRisk = num(position.initialRisk);
  const unrealizedPnl = (current - entry) * position.quantity;
  const unrealizedPnlPct = entry > 0 ? ((current - entry) / entry) * 100 : 0;
  const rMultiple = initialRisk > 0 ? unrealizedPnl / initialRisk : 0;
  const distToStop = current > 0 ? ((current - stop) / current) * 100 : 0;
  const distToTarget = current > 0 ? ((target - current) / current) * 100 : 0;
  const costBasis = position.quantity * entry;
  const daysHeld = position.entryDate
    ? Math.max(0, Math.floor((Date.now() - new Date(position.entryDate).getTime()) / 86400000))
    : 0;

  return (
    <Card variant="glass" className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold">{position.symbol}</h3>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-semibold",
                setupBadgeColor(position.setupType)
              )}
            >
              {position.setupType}
            </span>
            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-xs font-medium",
                regimeBgColor(position.regimeAtEntry)
              )}
            >
              {position.regimeAtEntry.replace("_", " ")}
            </span>
            {preferredSetups && position.setupType && !preferredSetups.includes(position.setupType) && (
              <span className="rounded px-1.5 py-0.5 text-[9px] font-medium bg-amber-500/10 text-amber-500">
                Off-strategy
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {position.companyName || position.symbol}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium",
              position.managedBy === "altoguarda"
                ? "text-accent"
                : "text-muted-foreground"
            )}
          >
            {position.managedBy === "altoguarda" ? "RB" : "User"}
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">
            {position.broker}
          </span>
        </div>
      </div>

      {/* P&L row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Entry</p>
          <p className="text-sm font-semibold tabular-nums">
            {formatCurrency(entry)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Current</p>
          <p className="text-sm font-semibold tabular-nums">
            {formatCurrency(current)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">P&L</p>
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              pnlColor(unrealizedPnl)
            )}
          >
            {formatCurrency(unrealizedPnl)}{" "}
            <span className="text-xs">
              ({formatPct(unrealizedPnlPct)})
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">R-Multiple</p>
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              pnlColor(rMultiple)
            )}
          >
            {formatR(rMultiple)}
          </p>
        </div>
      </div>

      {/* Stop info */}
      <div className="grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Stop</p>
          <p className="text-sm font-semibold tabular-nums text-loss">
            {formatCurrency(stop)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Method</p>
          <StopIcon method={position.stopMethod} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">To Stop</p>
          <p className="text-sm font-medium tabular-nums text-loss">
            {distToStop.toFixed(1)}%
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">To Target</p>
          <p className="text-sm font-medium tabular-nums text-profit">
            +{distToTarget.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Progress bar: stop → target */}
      <PriceProgressBar
        stop={stop}
        entry={entry}
        current={current}
        target={target}
      />

      {/* Bottom row */}
      <div className="flex items-center justify-between border-t border-border pt-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {daysHeld}d held
          </span>
          <span>
            Time stop: {position.timeStopDays ?? "—"}d
          </span>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {position.quantity} × {formatCurrency(entry)} ={" "}
          {formatCurrency(costBasis)}
        </p>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-2 border-t border-border pt-3">
        <button
          type="button"
          onClick={() => onTightenStop(position.id, position.symbol, stop)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted/40 active:scale-[0.98]"
        >
          <ArrowUpRight className="h-3 w-3" />
          Tighten Stop
        </button>
        <button
          type="button"
          onClick={() => onClose(position.id, position.symbol)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-loss/10 px-3 py-1.5 text-xs font-medium text-loss transition-colors hover:bg-loss/20 active:scale-[0.98]"
        >
          <X className="h-3 w-3" />
          Close Position
        </button>
        <AskAgentButton
          prompt={`How is my ${position.symbol} position doing? ${unrealizedPnlPct >= 0 ? "+" : ""}${unrealizedPnlPct.toFixed(1)}% P&L, ${stop > 0 ? `${distToStop.toFixed(1)}% from stop` : "no stop set"}`}
          label="Ask Agent"
        />
        <a
          href={`/reflections?symbol=${position.symbol}`}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/10 hover:text-accent"
        >
          <Brain className="h-3 w-3" />
          Past Lessons
        </a>
      </div>
    </Card>
  );
}

export default function PositionsPage() {
  const { data: rsData } = useRegimeStrategy();
  const preferredSetups = rsData?.preferredSetupTypes;
  const { data, isLoading, error, mutate } = useTrackedPositions();
  const [closing, setClosing] = useState<number | null>(null);

  const handleClose = useCallback(
    async (id: number, symbol: string) => {
      if (!window.confirm(`Close ${symbol} at market?`)) return;
      setClosing(id);
      try {
        const res = await fetch(`/api/positions/${id}/close`, { method: "POST" });
        const result = await res.json();
        if (res.ok && result.success) {
          toast.success("Close order submitted", {
            description: `Market sell order for ${symbol} sent to broker`,
            action: { label: "View Orders", onClick: () => window.location.assign("/orders") },
          });
          mutate();
        } else {
          toast.error("Failed to close", { description: result.error ?? "Unknown error" });
        }
      } catch {
        toast.error("Failed to close position");
      } finally {
        setClosing(null);
      }
    },
    [mutate]
  );

  const handleTightenStop = useCallback(
    async (id: number, symbol: string, currentStop: number) => {
      const input = window.prompt(
        `Tighten stop for ${symbol}\nCurrent stop: $${currentStop.toFixed(2)}\n\nEnter new stop price (must be ≥ current):`,
        currentStop.toFixed(2)
      );
      if (!input) return;
      const newStop = parseFloat(input);
      if (Number.isNaN(newStop) || newStop <= 0) {
        toast.error("Invalid stop price");
        return;
      }
      if (newStop < currentStop) {
        toast.error("Stop loosening is blocked", {
          description: `New stop ($${newStop.toFixed(2)}) must be ≥ current ($${currentStop.toFixed(2)})`,
        });
        return;
      }
      try {
        const res = await fetch(`/api/positions/${id}/stop`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stopPrice: newStop }),
        });
        const result = await res.json();
        if (res.ok) {
          toast.success("Stop tightened", {
            description: `${symbol} stop moved to $${newStop.toFixed(2)}`,
          });
          mutate();
        } else {
          toast.error("Failed to adjust stop", { description: result.error });
        }
      } catch {
        toast.error("Failed to adjust stop");
      }
    },
    [mutate]
  );

  const positions = data?.positions ?? [];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Open Positions</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-semibold text-muted-foreground animate-pulse">
            …
          </span>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Open Positions</h1>
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <h2 className="mb-2 text-lg font-semibold text-loss">Failed to load positions</h2>
            <p className="text-sm text-muted-foreground">
              {error.message || "An unexpected error occurred."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (positions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">Open Positions</h1>
        </div>
        <EmptyState
          icon={Wallet}
          title="No open positions"
          description="Once you approve a trade proposal, your positions will appear here with real-time P&L, stop protection status, and R-multiple tracking."
          actionLabel="Discover Setups"
          actionHref="/discover"
          secondaryLabel="View Orders"
          secondaryHref="/orders"
          mood="info"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <LifecycleBreadcrumb activeStep="position" />
      {/* Header */}
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Open Positions</h1>
        <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-semibold text-accent">
          {positions.length}
        </span>
      </div>

      {/* Cards */}
      <div className="grid gap-6 lg:grid-cols-2 stagger-children">
        {positions.map((p) => (
          <PositionCard
            key={p.id}
            position={p}
            onClose={handleClose}
            onTightenStop={handleTightenStop}
            preferredSetups={preferredSetups}
          />
        ))}
      </div>
    </div>
  );
}
