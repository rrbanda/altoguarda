"use client";

import type { RegimeData } from "@/types/trading";
import { Card, CardTitle } from "@/components/ui/Card";
import { FreshnessIndicator } from "@/components/ui/FreshnessIndicator";
import { regimeBgColor, cn } from "@/lib/utils";

interface RegimeCardProps {
  regime: RegimeData;
  heatCurrent: number;
  heatMax: number;
}

/** SVG semicircular arc gauge */
function HeatGauge({
  current,
  max,
  className,
}: {
  current: number;
  max: number;
  className?: string;
}) {
  const pct = Math.min(current / max, 1);
  const radius = 36;
  const stroke = 6;
  const cx = 44;
  const cy = 44;

  // Arc from 180° to 0° (left to right semicircle)
  const startAngle = Math.PI;
  const endAngle = Math.PI * (1 - pct);
  const x1 = cx + radius * Math.cos(startAngle);
  const y1 = cy - radius * Math.sin(startAngle);
  const x2 = cx + radius * Math.cos(endAngle);
  const y2 = cy - radius * Math.sin(endAngle);
  const largeArc = pct > 0.5 ? 1 : 0;

  const color =
    pct > 0.9
      ? "var(--color-loss-raw)"
      : pct > 0.7
        ? "var(--color-moderate)"
        : "var(--color-profit-raw)";

  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      <svg width="88" height="52" viewBox="0 0 88 52" className="overflow-visible">
        {/* Background track */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="var(--bg-tertiary)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {/* Filled arc */}
        {pct > 0.01 && (
          <path
            d={`M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 4px ${color})`,
              transition: "d 0.8s ease-out",
            }}
          />
        )}
      </svg>
      <div className="absolute bottom-0 text-center">
        <span className="text-lg font-bold tabular-nums" style={{ color }}>
          {current.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

export function RegimeCard({ regime, heatCurrent, heatMax }: RegimeCardProps) {
  return (
    <Card variant="glass">
      <CardTitle>
        <span>Market Regime</span>
        <FreshnessIndicator
          timestamp={regime.lastUpdated}
          maxAgeSeconds={300}
        />
      </CardTitle>

      <div className="mt-3 flex items-start justify-between">
        {/* Regime badge */}
        <div className="space-y-3">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold shadow-sm",
              regimeBgColor(regime.current)
            )}
          >
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                regime.current === "RISK_ON"
                  ? "bg-regime-on"
                  : regime.current === "MODERATE"
                    ? "bg-regime-moderate"
                    : regime.current === "CAUTIOUS"
                      ? "bg-regime-cautious"
                      : "bg-regime-off"
              )}
            />
            {regime.current.replace("_", " ")}
          </span>

          {/* Quick stats */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div>
              <span className="text-muted-foreground">SPY</span>{" "}
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  regime.spyChange >= 0 ? "text-profit" : "text-loss"
                )}
              >
                {regime.spyChange >= 0 ? "+" : ""}
                {regime.spyChange.toFixed(2)}%
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">VIX</span>{" "}
              <span className="font-semibold tabular-nums">{regime.vix.toFixed(1)}</span>
            </div>
          </div>
        </div>

        {/* Heat gauge */}
        <div className="flex flex-col items-center">
          <HeatGauge current={heatCurrent} max={heatMax} />
          <span className="mt-0.5 text-[10px] font-medium text-muted-foreground">
            Heat {heatMax.toFixed(1)}% max
          </span>
        </div>
      </div>
    </Card>
  );
}
