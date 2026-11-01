"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { useMarketMovers } from "@/lib/hooks/use-market-movers";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";

function formatPct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function formatPrice(n: number): string {
  return n >= 1 ? n.toFixed(2) : n.toFixed(4);
}

export function MarketMoversPanel() {
  const { data, isLoading, error } = useMarketMovers();

  if (error) return null;

  return (
    <Card variant="glass" className="p-6 h-full flex flex-col">
      <CardTitle className="text-xs mb-4">Market Movers</CardTitle>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-6 rounded bg-muted/30 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {/* Gainers */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-medium text-gain">
              <TrendingUp className="h-3 w-3" /> Top Gainers
            </div>
            <div className="space-y-1.5">
              {(data?.gainers ?? []).slice(0, 5).map((m) => (
                <div
                  key={m.symbol}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="font-medium">{m.symbol}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-muted-foreground">
                      ${formatPrice(m.price)}
                    </span>
                    <span className="text-gain font-medium">
                      {formatPct(m.percent_change)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Losers */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-medium text-loss">
              <TrendingDown className="h-3 w-3" /> Top Losers
            </div>
            <div className="space-y-1.5">
              {(data?.losers ?? []).slice(0, 5).map((m) => (
                <div
                  key={m.symbol}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="font-medium">{m.symbol}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-muted-foreground">
                      ${formatPrice(m.price)}
                    </span>
                    <span className="text-loss font-medium">
                      {formatPct(m.percent_change)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
