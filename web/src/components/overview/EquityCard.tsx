"use client";

import { Card, CardTitle, CardValue } from "@/components/ui/Card";
import { Sparkline } from "@/components/ui/Sparkline";
import { formatCurrency, formatPct, pnlColor, cn } from "@/lib/utils";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import { TrendingUp, TrendingDown } from "lucide-react";
import { useMemo } from "react";

interface EquityCardProps {
  equity: number;
  previousClose: number;
  lastReconciled: string;
}

export function EquityCard({
  equity,
  previousClose,
  lastReconciled,
}: EquityCardProps) {
  const change = equity - previousClose;
  const changePct = previousClose !== 0 ? (change / previousClose) * 100 : 0;
  const isPositive = change >= 0;

  // Generate synthetic sparkline data (in production this would come from historical API)
  const sparkData = useMemo(() => {
    const points = 20;
    const base = previousClose || equity;
    const data: number[] = [];
    let current = base;
    for (let i = 0; i < points; i++) {
      current += (Math.random() - 0.48) * base * 0.005;
      data.push(current);
    }
    data.push(equity);
    return data;
  }, [equity, previousClose]);

  return (
    <Card variant="glass">
      <CardTitle>
        <span>Equity</span>
        <FreshnessIndicator timestamp={lastReconciled} maxAgeSeconds={300} />
      </CardTitle>
      <CardValue>{formatCurrency(equity)}</CardValue>
      <div
        className={cn(
          "mt-2 flex items-center gap-1.5 text-sm font-medium",
          pnlColor(change),
          isPositive ? "text-glow-profit" : change < 0 ? "text-glow-loss" : ""
        )}
      >
        {isPositive ? (
          <TrendingUp className="h-3.5 w-3.5" />
        ) : (
          <TrendingDown className="h-3.5 w-3.5" />
        )}
        <span className="tabular-nums">
          {formatCurrency(Math.abs(change))} ({formatPct(changePct)})
        </span>
      </div>
      {equity > 0 && (
        <Sparkline
          data={sparkData}
          color={isPositive ? "profit" : change < 0 ? "loss" : "neutral"}
          height={36}
          className="mt-3 -mx-1"
        />
      )}
    </Card>
  );
}
