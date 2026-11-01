import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number, decimals = 2): string {
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatR(value: number): string {
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}R`;
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

/**
 * Compute relative time string from seconds.
 * Callers must provide the pre-computed age in seconds
 * to avoid calling Date.now() during SSR prerender.
 */
export function formatSecondsAgo(diffSeconds: number): string {
  if (diffSeconds < 0) return "just now";
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
  return `${Math.floor(diffSeconds / 86400)}d ago`;
}

export function freshnessColor(
  ageSeconds: number,
  maxAgeSeconds: number
): "green" | "yellow" | "red" {
  const ratio = ageSeconds / maxAgeSeconds;
  if (ratio < 0.5) return "green";
  if (ratio < 1.0) return "yellow";
  return "red";
}

export function pnlColor(value: number): string {
  if (value > 0) return "text-profit";
  if (value < 0) return "text-loss";
  return "text-neutral";
}

export function regimeColor(regime: string): string {
  switch (regime) {
    case "RISK_ON":
      return "text-regime-on";
    case "MODERATE":
      return "text-regime-moderate";
    case "CAUTIOUS":
      return "text-regime-cautious";
    case "OFF":
      return "text-regime-off";
    default:
      return "text-muted-foreground";
  }
}

export function regimeBgColor(regime: string): string {
  switch (regime) {
    case "RISK_ON":
      return "bg-regime-on/10 text-regime-on";
    case "MODERATE":
      return "bg-regime-moderate/10 text-regime-moderate";
    case "CAUTIOUS":
      return "bg-regime-cautious/10 text-regime-cautious";
    case "OFF":
      return "bg-regime-off/10 text-regime-off";
    default:
      return "bg-muted text-muted-foreground";
  }
}
