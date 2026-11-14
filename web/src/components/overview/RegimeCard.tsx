"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { HeatGauge } from "@/components/ui/HeatGauge";
import { regimeBgColor, cn } from "@/lib/utils";

interface RegimeCardProps {
  regime: string;
  vix: number;
  spyChange: number;
  qqqChange?: number;
  heatCurrent: number;
  heatMax: number;
}

export function RegimeCard({
  regime,
  vix,
  spyChange,
  qqqChange,
  heatCurrent,
  heatMax,
}: RegimeCardProps) {
  return (
    <Card variant="glass">
      <CardTitle>
        <span>Market Regime</span>
      </CardTitle>

      <div className="mt-3 flex items-start justify-between">
        <div className="space-y-3">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold shadow-sm",
              regimeBgColor(regime)
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                regime === "RISK_ON"
                  ? "bg-regime-on"
                  : regime === "MODERATE"
                    ? "bg-regime-moderate"
                    : regime === "CAUTIOUS"
                      ? "bg-regime-cautious"
                      : "bg-regime-off"
              )}
            />
            {regime.replace("_", " ")}
          </span>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div>
              <span className="text-muted-foreground">SPY</span>{" "}
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  spyChange >= 0 ? "text-profit" : "text-loss"
                )}
              >
                {spyChange >= 0 ? "+" : ""}
                {spyChange.toFixed(2)}%
              </span>
            </div>
            {qqqChange != null && (
              <div>
                <span className="text-muted-foreground">QQQ</span>{" "}
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    qqqChange >= 0 ? "text-profit" : "text-loss"
                  )}
                >
                  {qqqChange >= 0 ? "+" : ""}
                  {qqqChange.toFixed(2)}%
                </span>
              </div>
            )}
            <div>
              <span className="text-muted-foreground">VIX</span>{" "}
              <span className="font-semibold tabular-nums">{vix.toFixed(1)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <HeatGauge current={heatCurrent} max={heatMax} size="md" showLabel={false} />
          <span className="mt-0.5 text-[10px] font-medium text-muted-foreground">
            Heat {heatMax.toFixed(1)}% max
          </span>
        </div>
      </div>
    </Card>
  );
}
