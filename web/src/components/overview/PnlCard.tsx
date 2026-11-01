"use client";

import { Card, CardTitle, CardValue } from "@/components/ui/Card";
import { formatCurrency, formatPct, pnlColor, cn } from "@/lib/utils";

interface PnlCardProps {
  todayPnl: number;
  todayPnlPct: number;
  dailyLossLimitPct: number;
}

export function PnlCard({
  todayPnl,
  todayPnlPct,
  dailyLossLimitPct,
}: PnlCardProps) {
  const usedPct = Math.abs(Math.min(todayPnlPct, 0));
  const limitPct = Math.abs(dailyLossLimitPct);
  const progressPct = Math.min((usedPct / limitPct) * 100, 100);
  const isBlocked = usedPct >= limitPct;

  return (
    <Card variant="glass">
      <CardTitle>Today P&L</CardTitle>
      <CardValue
        className={cn(
          pnlColor(todayPnl),
          todayPnl > 0 ? "text-glow-profit" : todayPnl < 0 ? "text-glow-loss" : ""
        )}
      >
        {formatCurrency(todayPnl)}
      </CardValue>
      <p
        className={cn(
          "mt-1 text-sm font-medium tabular-nums",
          pnlColor(todayPnl)
        )}
      >
        {formatPct(todayPnlPct)}
      </p>

      {/* Loss limit progress */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="font-medium">Daily loss limit</span>
          <span className="tabular-nums">
            {usedPct.toFixed(2)}% / {limitPct.toFixed(1)}%
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-700 ease-out animate-progress",
              progressPct > 80
                ? "progress-gradient-loss"
                : progressPct > 50
                  ? "bg-regime-moderate"
                  : "progress-gradient-profit"
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
        {isBlocked && (
          <p className="mt-1.5 text-[11px] font-bold text-loss animate-soft-pulse tracking-wide">
            ⚠ NEW ENTRIES BLOCKED
          </p>
        )}
      </div>
    </Card>
  );
}
