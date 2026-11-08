"use client";

import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

const REGIME_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  RISK_ON: { bg: "bg-profit/10", text: "text-profit", dot: "bg-profit" },
  MODERATE: { bg: "bg-amber-500/10", text: "text-amber-500", dot: "bg-amber-500" },
  CAUTIOUS: { bg: "bg-orange-500/10", text: "text-orange-500", dot: "bg-orange-500" },
  OFF: { bg: "bg-loss/10", text: "text-loss", dot: "bg-loss" },
};

export function RegimeBanner() {
  const { data, isLoading } = useRegimeStrategy();

  if (isLoading || !data) return null;

  const style = REGIME_STYLES[data.regime] ?? REGIME_STYLES.MODERATE;

  return (
    <div
      className={`flex items-center justify-between rounded-lg border border-border/50 px-4 py-2.5 ${style.bg}`}
    >
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          <span className={`inline-block h-2 w-2 rounded-full ${style.dot}`} />
          <span className={`text-sm font-medium ${style.text}`}>
            {data.regime.replace("_", " ")}
          </span>
        </div>
        <span className="text-sm text-muted-foreground">{data.scanLabel}</span>
      </div>
      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span>Min score: {data.minBaseScore}</span>
        <span>Max new: {data.maxNewCandidates}</span>
      </div>
      {data.regimeGuidance && (
        <p className="mt-1.5 text-[11px] text-muted-foreground/80 leading-relaxed line-clamp-1">
          {data.regimeGuidance}
        </p>
      )}
    </div>
  );
}
