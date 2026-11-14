"use client";

import Link from "next/link";
import { ChevronRight, BarChart2 } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/Card";
import { cn, formatCurrency, formatR, pnlColor } from "@/lib/utils";

export interface GlancePosition {
  symbol: string;
  setupType: string;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  rMultiple: number | null;
  stopDistancePct: number | null;
  daysHeld: number | null;
  timeStopDays: number | null;
}

const MAX_ROWS = 8;

function StopBar({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-loss/60 text-[10px]">none</span>;
  const clamped = Math.min(Math.max(pct, 0), 15);
  const width = (clamped / 15) * 100;
  const color =
    pct < 2 ? "bg-loss" : pct < 5 ? "bg-amber-500" : "bg-profit/60";

  return (
    <div className="flex items-center gap-1.5">
      <div className="h-1.5 w-12 rounded-full bg-muted/60 overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-all duration-500", color)}
          style={{ width: `${width}%` }}
        />
      </div>
      <span className="text-[10px] tabular-nums text-muted-foreground">
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}

export function PositionsGlance({
  positions,
}: {
  positions: GlancePosition[];
}) {
  const visible = positions.slice(0, MAX_ROWS);

  return (
    <Card variant="glass" className="p-0 overflow-hidden h-full" noHover>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <BarChart2 className="h-4 w-4 text-accent" />
        <CardTitle>Positions</CardTitle>
        <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">
          {positions.length} open
        </span>
        <Link
          href="/positions"
          className="text-[10px] font-medium text-accent hover:underline inline-flex items-center gap-0.5"
        >
          All <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
          No open positions
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border/50 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2 text-left">Symbol</th>
                <th className="px-3 py-2 text-right">P&L</th>
                <th className="px-3 py-2 text-right">R</th>
                <th className="px-3 py-2 text-left">Stop dist.</th>
                <th className="px-3 py-2 text-right hidden sm:table-cell">Days</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30 stagger-children">
              {visible.map((p) => (
                <tr
                  key={p.symbol}
                  className="hover:bg-accent/5 transition-colors"
                >
                  <td className="px-4 py-2.5">
                    <span className="font-medium">{p.symbol}</span>
                    <span className="ml-1.5 text-[10px] text-muted-foreground">
                      {p.setupType}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right font-medium tabular-nums",
                      pnlColor(p.unrealizedPnl)
                    )}
                  >
                    {p.unrealizedPnl >= 0 ? "+" : ""}
                    {formatCurrency(p.unrealizedPnl)}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right font-medium tabular-nums",
                      p.rMultiple != null ? pnlColor(p.rMultiple) : ""
                    )}
                  >
                    {p.rMultiple != null ? formatR(p.rMultiple) : "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    <StopBar pct={p.stopDistancePct} />
                  </td>
                  <td className="px-3 py-2.5 text-right text-muted-foreground tabular-nums hidden sm:table-cell">
                    {p.daysHeld != null ? p.daysHeld : "—"}
                    {p.timeStopDays != null ? `/${p.timeStopDays}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {positions.length > MAX_ROWS && (
            <Link
              href="/positions"
              className="flex items-center justify-center gap-1 px-4 py-2.5 text-xs font-medium text-accent hover:bg-accent/5 transition-colors border-t border-border/50"
            >
              View all {positions.length} positions
              <ChevronRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}
