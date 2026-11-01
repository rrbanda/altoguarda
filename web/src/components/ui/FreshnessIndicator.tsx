"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { freshnessColor } from "@/lib/utils";

interface FreshnessIndicatorProps {
  timestamp: string;
  maxAgeSeconds: number;
  label?: string;
  className?: string;
}

function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function FreshnessIndicator({
  timestamp,
  maxAgeSeconds,
  label,
  className,
}: FreshnessIndicatorProps) {
  const [ageSeconds, setAgeSeconds] = useState<number | null>(null);

  useEffect(() => {
    function update() {
      setAgeSeconds(
        Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000)
      );
    }
    update();
    const id = setInterval(update, 5_000);
    return () => clearInterval(id);
  }, [timestamp]);

  if (ageSeconds === null) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-[11px] text-muted-foreground", className)}>
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
        {label && <span>{label}:</span>}
        <span>…</span>
      </span>
    );
  }

  const color = freshnessColor(ageSeconds, maxAgeSeconds);

  const dotColorClass =
    color === "green"
      ? "bg-profit shadow-[0_0_4px_var(--color-profit)]"
      : color === "yellow"
        ? "bg-regime-moderate shadow-[0_0_4px_var(--color-regime-moderate)]"
        : "bg-loss shadow-[0_0_4px_var(--color-loss)]";

  const textColorClass =
    color === "green"
      ? "text-profit"
      : color === "yellow"
        ? "text-regime-moderate"
        : "text-loss";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[11px] tabular-nums",
        textColorClass,
        className
      )}
      title={`Last updated: ${new Date(timestamp).toLocaleString()}`}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotColorClass)} />
      {label && <span className="text-muted-foreground">{label}:</span>}
      <span>{formatAge(ageSeconds)}</span>
      {color === "red" && (
        <span className="font-bold uppercase tracking-wide animate-soft-pulse">STALE</span>
      )}
    </span>
  );
}
