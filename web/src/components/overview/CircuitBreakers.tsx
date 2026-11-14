"use client";

import type { CircuitBreaker } from "@/types/trading";
import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";

interface CircuitBreakersProps {
  breakers: CircuitBreaker[];
}

export function CircuitBreakers({ breakers }: CircuitBreakersProps) {
  return (
    <Card variant="glass" className="h-full" noHover>
      <CardTitle>Circuit Breakers</CardTitle>
      <div className="mt-3 space-y-4">
        {breakers.map((breaker) => {
          const absValue = Math.abs(breaker.currentValue);
          const absThreshold = Math.abs(breaker.threshold);
          const pct = Math.min((absValue / absThreshold) * 100, 100);

          const statusLabel =
            breaker.status === "TRIGGERED"
              ? "TRIGGERED"
              : breaker.status === "WARNING"
                ? "WARN"
                : "OK";

          return (
            <div key={breaker.name}>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">
                  {breaker.label}
                </span>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-muted-foreground">
                    {breaker.currentValue}
                    {breaker.unit} / {breaker.threshold}
                    {breaker.unit}
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide",
                      breaker.status === "TRIGGERED" &&
                        "bg-loss/10 text-loss",
                      breaker.status === "WARNING" &&
                        "bg-regime-moderate/10 text-regime-moderate",
                      breaker.status === "OK" && "bg-profit/10 text-profit"
                    )}
                  >
                    {statusLabel}
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-700 ease-out animate-progress",
                    breaker.status === "TRIGGERED"
                      ? "progress-gradient-loss"
                      : pct > 80
                        ? "bg-regime-moderate"
                        : "progress-gradient-profit"
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
