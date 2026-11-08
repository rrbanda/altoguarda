let _gradientCounter = 0;

export function uniqueGradientId(prefix: string): string {
  return `${prefix}-${++_gradientCounter}`;
}

export function isDarkMode(): boolean {
  if (typeof document === "undefined") return true;
  return (
    document.documentElement.classList.contains("dark") ||
    (!document.documentElement.classList.contains("light") &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  );
}

export function resolveChartColor(
  varName: string,
  el?: HTMLElement | null,
): string {
  if (typeof document === "undefined") return "";
  const target = el ?? document.documentElement;
  return getComputedStyle(target).getPropertyValue(varName).trim();
}

function withAlpha(color: string, alpha: number): string {
  const hex = color.replace("#", "");
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return color;
}

export const OVERLAY_COLORS = {
  sma50: (el?: HTMLElement | null) =>
    withAlpha(resolveChartColor("--accent", el) || "#6366f1", 0.85),
  sma200: (el?: HTMLElement | null) =>
    withAlpha(resolveChartColor("--color-moderate", el) || "#f59e0b", 0.75),
  entry: (el?: HTMLElement | null) =>
    resolveChartColor("--accent", el) || "#6366f1",
  stop: (el?: HTMLElement | null) =>
    resolveChartColor("--color-loss-raw", el) || "#ef4444",
  target: (el?: HTMLElement | null) =>
    resolveChartColor("--color-profit-raw", el) || "#10b981",
};

export const RATING_COLORS: Record<string, string> = {
  STRONG_BUY: "var(--color-profit-raw)",
  BUY: "var(--color-profit-raw)",
  HOLD: "var(--color-moderate)",
  SELL: "var(--color-cautious)",
  STRONG_SELL: "var(--color-loss-raw)",
  REVIEW: "var(--color-neutral-raw)",
};
