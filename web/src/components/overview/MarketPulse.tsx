"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { cn, regimeColor, regimeBgColor } from "@/lib/utils";
import type { CircuitBreaker } from "@/types/trading";
import type { BrokerQuote } from "@/lib/broker/types";
import { Shield, TrendingUp, TrendingDown } from "lucide-react";

interface MarketPulseProps {
  regime: string;
  spyQuote: BrokerQuote | null;
  qqqQuote: BrokerQuote | null;
  vixLevel: number | null;
  breakers: CircuitBreaker[];
}

function IndexTicker({
  label,
  quote,
}: {
  label: string;
  quote: BrokerQuote | null;
}) {
  if (!quote) {
    return (
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="text-muted-foreground">—</span>
      </div>
    );
  }

  const isUp = quote.changePct >= 0;
  const Icon = isUp ? TrendingUp : TrendingDown;

  return (
    <div className="flex items-center justify-between text-xs">
      <span className="font-medium">{label}</span>
      <div className="flex items-center gap-2">
        <span className="tabular-nums">${quote.last.toFixed(2)}</span>
        <span
          className={cn(
            "inline-flex items-center gap-0.5 tabular-nums font-medium",
            isUp ? "text-profit" : "text-loss"
          )}
        >
          <Icon className="h-3 w-3" />
          {isUp ? "+" : ""}
          {quote.changePct.toFixed(2)}%
        </span>
      </div>
    </div>
  );
}

function BreakerMini({ breakers }: { breakers: CircuitBreaker[] }) {
  const triggered = breakers.filter((b) => b.status === "TRIGGERED").length;
  const warning = breakers.filter((b) => b.status === "WARNING").length;
  const total = breakers.length;
  const ok = total - triggered - warning;

  return (
    <div className="flex items-center gap-2 text-xs">
      <Shield className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-muted-foreground">Breakers</span>
      <div className="ml-auto flex items-center gap-1.5">
        {triggered > 0 && (
          <span className="inline-flex h-5 items-center gap-1 rounded-md bg-loss/10 px-1.5 text-[10px] font-bold text-loss">
            {triggered} TRIP
          </span>
        )}
        {warning > 0 && (
          <span className="inline-flex h-5 items-center gap-1 rounded-md bg-regime-moderate/10 px-1.5 text-[10px] font-bold text-regime-moderate">
            {warning} WARN
          </span>
        )}
        <span className="inline-flex h-5 items-center rounded-md bg-profit/10 px-1.5 text-[10px] font-bold text-profit">
          {ok}/{total} OK
        </span>
      </div>
    </div>
  );
}

export function MarketPulse({
  regime,
  spyQuote,
  qqqQuote,
  vixLevel,
  breakers,
}: MarketPulseProps) {
  return (
    <Card variant="glass" className="p-4" noHover>
      <CardTitle>Market Pulse</CardTitle>

      {/* Regime badge */}
      <div className="mt-3 flex items-center gap-2">
        <span
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-bold tracking-wider uppercase",
            regimeBgColor(regime),
            regimeColor(regime)
          )}
        >
          {regime}
        </span>
        {vixLevel != null && (
          <span className="text-xs text-muted-foreground tabular-nums">
            VIX {vixLevel.toFixed(1)}
          </span>
        )}
      </div>

      {/* Index tickers */}
      <div className="mt-3 space-y-2">
        <IndexTicker label="SPY" quote={spyQuote} />
        <IndexTicker label="QQQ" quote={qqqQuote} />
      </div>

      {/* Circuit breakers summary */}
      {breakers.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <BreakerMini breakers={breakers} />
        </div>
      )}
    </Card>
  );
}
