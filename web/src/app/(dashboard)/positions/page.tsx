"use client";

import { ArrowUp, Zap, Circle, Clock, Wallet } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { CardSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  cn,
  formatCurrency,
  formatPct,
  formatR,
  pnlColor,
  regimeBgColor,
} from "@/lib/utils";
import { usePositions } from "@/lib/hooks/use-positions";
import type { Position, StopMethod } from "@/types/trading";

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

function StopIcon({ method }: { method: StopMethod }) {
  switch (method) {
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
        {/* Entry marker */}
        <div
          className="absolute top-0 h-full w-0.5 bg-muted-foreground/40 rounded-full"
          style={{ left: `${entryPct}%` }}
        />
        {/* Current price fill */}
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

function PositionCard({ position }: { position: Position }) {
  const distToStop =
    ((position.currentPrice - position.currentStop) / position.currentPrice) *
    100;
  const distToTarget =
    ((position.targetPrice - position.currentPrice) / position.currentPrice) *
    100;
  const costBasis = position.quantity * position.avgEntryPrice;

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
          </div>
          <p className="text-sm text-muted-foreground">
            {position.companyName}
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
            {formatCurrency(position.avgEntryPrice)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Current</p>
          <p className="text-sm font-semibold tabular-nums">
            {formatCurrency(position.currentPrice)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">P&L</p>
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              pnlColor(position.unrealizedPnl)
            )}
          >
            {formatCurrency(position.unrealizedPnl)}{" "}
            <span className="text-xs">
              ({formatPct(position.unrealizedPnlPct)})
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">R-Multiple</p>
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              pnlColor(position.rMultiple)
            )}
          >
            {formatR(position.rMultiple)}
          </p>
        </div>
      </div>

      {/* Stop info */}
      <div className="grid grid-cols-2 gap-4 rounded-lg bg-muted/50 p-3 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Stop</p>
          <p className="text-sm font-semibold tabular-nums text-loss">
            {formatCurrency(position.currentStop)}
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
        stop={position.currentStop}
        entry={position.avgEntryPrice}
        current={position.currentPrice}
        target={position.targetPrice}
      />

      {/* Bottom row */}
      <div className="flex items-center justify-between border-t border-border pt-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {position.daysHeld}d held
          </span>
          <span>
            Time stop: {position.timeStopDays}d
          </span>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          {position.quantity} × {formatCurrency(position.avgEntryPrice)} ={" "}
          {formatCurrency(costBasis)}
        </p>
      </div>
    </Card>
  );
}

export default function PositionsPage() {
  const { data, isLoading, error } = usePositions();

  const positions: Position[] = (data?.positions ?? []).map((p, idx) => {
    const qty = num(p.quantity);
    const entry = num(p.avgEntryPrice);
    const current = num(p.currentPrice);
    const initialRisk = entry * 0.07;

    return {
      id: idx,
      symbol: p.symbol,
      companyName: p.companyName || p.symbol,
      quantity: qty,
      avgEntryPrice: entry,
      currentPrice: current,
      entryDate: "",
      setupType: "VCP" as const,
      regimeAtEntry: "RISK_ON" as const,
      initialRisk,
      currentStop: entry * 0.93,
      stopMethod: "INITIAL" as const,
      targetPrice: entry * 1.2,
      status: "OPEN" as const,
      managedBy: "user" as const,
      broker: "ibkr" as const,
      unrealizedPnl: num(p.unrealizedPnl),
      unrealizedPnlPct: num(p.unrealizedPnlPct),
      rMultiple: initialRisk > 0 ? num(p.unrealizedPnl) / initialRisk : 0,
      daysHeld: 0,
      timeStopDays: 20,
    };
  });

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
        <h1 className="text-2xl font-bold">Open Positions</h1>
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
          <PositionCard key={p.id} position={p} />
        ))}
      </div>
    </div>
  );
}
