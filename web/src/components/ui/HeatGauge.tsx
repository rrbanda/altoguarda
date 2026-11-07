import { cn } from "@/lib/utils";

interface HeatGaugeProps {
  current: number;
  max: number;
  size?: "sm" | "md";
  className?: string;
  showLabel?: boolean;
}

const SIZES = {
  sm: { width: 80, height: 48, viewBox: "0 0 80 48", radius: 32, stroke: 5, cx: 40, cy: 40, textClass: "text-sm" },
  md: { width: 88, height: 52, viewBox: "0 0 88 52", radius: 36, stroke: 6, cx: 44, cy: 44, textClass: "text-lg" },
} as const;

export function HeatGauge({
  current,
  max,
  size = "sm",
  className,
  showLabel = true,
}: HeatGaugeProps) {
  const s = SIZES[size];
  const pct = max > 0 ? Math.min(current / max, 1) : 0;
  const startAngle = Math.PI;
  const endAngle = Math.PI * (1 - pct);
  const x1 = s.cx + s.radius * Math.cos(startAngle);
  const y1 = s.cy - s.radius * Math.sin(startAngle);
  const x2 = s.cx + s.radius * Math.cos(endAngle);
  const y2 = s.cy - s.radius * Math.sin(endAngle);
  const largeArc = pct > 0.5 ? 1 : 0;
  const color =
    pct > 0.9
      ? "var(--color-loss-raw)"
      : pct > 0.7
        ? "var(--color-moderate)"
        : "var(--color-profit-raw)";

  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      <svg
        width={s.width}
        height={s.height}
        viewBox={s.viewBox}
        className="overflow-visible"
      >
        <path
          d={`M ${s.cx - s.radius} ${s.cy} A ${s.radius} ${s.radius} 0 0 1 ${s.cx + s.radius} ${s.cy}`}
          fill="none"
          stroke="var(--bg-tertiary)"
          strokeWidth={s.stroke}
          strokeLinecap="round"
        />
        {pct > 0.01 && (
          <path
            d={`M ${x1} ${y1} A ${s.radius} ${s.radius} 0 ${largeArc} 1 ${x2} ${y2}`}
            fill="none"
            stroke={color}
            strokeWidth={s.stroke}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 4px ${color})`,
              transition: "d 0.8s ease-out",
            }}
          />
        )}
      </svg>
      {size === "md" ? (
        <div className="absolute bottom-0 text-center">
          <span className="text-lg font-bold tabular-nums" style={{ color }}>
            {current.toFixed(1)}%
          </span>
        </div>
      ) : (
        <>
          <span
            className="text-sm font-bold tabular-nums -mt-1"
            style={{ color }}
          >
            {current.toFixed(1)}%
          </span>
          {showLabel && (
            <span className="text-[10px] text-muted-foreground">
              of {max.toFixed(1)}%
            </span>
          )}
        </>
      )}
    </div>
  );
}
