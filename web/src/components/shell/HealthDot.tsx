"use client";

import type { ServiceHealth } from "@/types/trading";
import { cn } from "@/lib/utils";

interface HealthDotProps {
  status: ServiceHealth;
  className?: string;
}

const statusConfig: Record<
  ServiceHealth,
  { color: string; glowColor: string; label: string; pulse: boolean }
> = {
  HEALTHY: {
    color: "bg-profit",
    glowColor: "shadow-[0_0_8px_var(--color-profit)]",
    label: "All systems healthy",
    pulse: false,
  },
  DEGRADED: {
    color: "bg-regime-moderate",
    glowColor: "shadow-[0_0_8px_var(--color-regime-moderate)]",
    label: "Some systems degraded",
    pulse: true,
  },
  DOWN: {
    color: "bg-loss",
    glowColor: "shadow-[0_0_8px_var(--color-loss)]",
    label: "System issues detected",
    pulse: true,
  },
  UNKNOWN: {
    color: "bg-neutral",
    glowColor: "",
    label: "Status unknown",
    pulse: false,
  },
};

export function HealthDot({ status, className }: HealthDotProps) {
  const config = statusConfig[status];

  return (
    <span
      title={config.label}
      aria-label={config.label}
      className={cn("relative inline-flex h-2.5 w-2.5", className)}
    >
      {config.pulse && (
        <span
          className={cn(
            "absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping",
            config.color
          )}
        />
      )}
      <span
        className={cn(
          "relative inline-flex h-2.5 w-2.5 rounded-full",
          config.color,
          config.glowColor
        )}
      />
    </span>
  );
}
