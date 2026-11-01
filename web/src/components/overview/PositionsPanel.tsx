"use client";

import type { Position } from "@/types/trading";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Wallet } from "lucide-react";
import {
  formatCurrency,
  formatR,
  pnlColor,
  cn,
} from "@/lib/utils";

interface PositionsPanelProps {
  positions: Position[];
}

function StopIcon({ method }: { method: string }) {
  switch (method) {
    case "TRAILING":
      return <span title="Trailing stop">▲</span>;
    case "BREAKEVEN":
      return <span title="Breakeven stop">⚡</span>;
    default:
      return <span title="Initial stop">●</span>;
  }
}

export function PositionsPanel({ positions }: PositionsPanelProps) {
  const openPositions = positions.filter(
    (p) => p.status === "OPEN" && p.managedBy === "altoguarda"
  );

  if (openPositions.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title="No open positions"
          description="Your portfolio is clear. Head to Discover to scan for setups, or check your Watchlist for stocks approaching entry zones."
          actionLabel="Discover Setups"
          actionHref="/discover"
          secondaryLabel="View Watchlist"
          secondaryHref="/watchlist"
          mood="info"
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      <CardHeader className="px-6 pt-5 pb-0">
        <CardTitle>
          Positions
          <span className="ml-1.5 rounded-md bg-accent/10 px-1.5 py-0.5 text-accent text-[10px] font-bold tabular-nums">
            {openPositions.length}
          </span>
        </CardTitle>
      </CardHeader>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="px-6 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Symbol</th>
              <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">P&L</th>
              <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">R</th>
              <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-center">Stop</th>
              <th className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Days</th>
              <th className="px-6 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground text-right">Current</th>
            </tr>
          </thead>
          <tbody>
            {openPositions.map((pos) => {
              const hasStop = pos.currentStop > 0;
              return (
                <tr
                  key={pos.id}
                  className={cn(
                    "border-b border-border last:border-0 table-row-hover cursor-pointer",
                    !hasStop && "bg-loss/[0.03]"
                  )}
                >
                  <td className="px-6 py-3">
                    <div className="font-medium">{pos.symbol}</div>
                    <div className="text-xs text-muted-foreground">
                      {pos.setupType} · {pos.quantity} shares
                    </div>
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular-nums ${pnlColor(pos.unrealizedPnl)}`}
                  >
                    {formatCurrency(pos.unrealizedPnl)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular-nums font-medium ${pnlColor(pos.rMultiple)}`}
                  >
                    {formatR(pos.rMultiple)}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <StopIcon method={pos.stopMethod} />
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                    {pos.daysHeld}d
                  </td>
                  <td className="px-6 py-3 text-right tabular-nums">
                    ${pos.currentPrice.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
