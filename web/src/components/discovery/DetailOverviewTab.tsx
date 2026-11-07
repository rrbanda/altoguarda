"use client";

import { useMemo } from "react";
import { Brain } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { PriceChart, type ChartOverlay, type PriceLine } from "@/components/ui/PriceChart";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { useQuote } from "@/lib/hooks/use-quotes";
import {
  computeSmaSeries,
  lastSmaValue,
  resolveDisplayPrice,
} from "@/lib/chart/sync";
import { parsePlanPrice } from "@/lib/chart/plan-levels";
import { OVERLAY_COLORS } from "@/lib/chart/colors";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";

interface Props {
  candidate: DiscoverCandidate;
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

export function DetailOverviewTab({ candidate: c }: Props) {
  const { candles, isLoading: chartLoading } = useChartData(c.symbol, 252);
  const { data: quote } = useQuote(c.symbol);

  const scanPrice = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const { price } = useMemo(
    () => resolveDisplayPrice({ quoteLast: quote?.last, lastClose, scanPrice }),
    [quote?.last, lastClose, scanPrice]
  );

  const pivot = c.pivotPrice ? parseFloat(c.pivotPrice) : null;
  const entryNum = c.planEntry ? parsePlanPrice(c.planEntry) : null;
  const stopNum = c.planStop ? parsePlanPrice(c.planStop) : null;
  const targetNum = c.planTarget ? parsePlanPrice(c.planTarget) : null;

  const sma50Series = useMemo(() => computeSmaSeries(candles, 50), [candles]);
  const sma200Series = useMemo(() => computeSmaSeries(candles, 200), [candles]);
  const sma50 = lastSmaValue(sma50Series);
  const sma200 = lastSmaValue(sma200Series);

  const chartOverlays: ChartOverlay[] = useMemo(() => {
    const out: ChartOverlay[] = [];
    if (sma50Series.length > 0) {
      out.push({ id: "sma50", title: "SMA50", color: OVERLAY_COLORS.sma50(), data: sma50Series, lineWidth: 1, style: "solid" });
    }
    if (sma200Series.length > 0) {
      out.push({ id: "sma200", title: "SMA200", color: OVERLAY_COLORS.sma200(), data: sma200Series, lineWidth: 1, style: "dashed" });
    }
    return out;
  }, [sma50Series, sma200Series]);

  const chartLines: PriceLine[] = useMemo(() => {
    const lines: PriceLine[] = [];
    if (stopNum) lines.push({ price: stopNum, color: "var(--color-loss)", label: "Stop", style: "dashed" });
    if (targetNum) lines.push({ price: targetNum, color: "var(--color-profit)", label: "Target", style: "dashed" });
    if (entryNum) {
      const entryNearPivot = pivot != null && Math.abs(entryNum - pivot) / pivot < 0.01;
      if (!entryNearPivot) lines.push({ price: entryNum, color: OVERLAY_COLORS.entry(), label: "Entry", style: "solid" });
    }
    if (pivot != null) {
      lines.push({
        price: pivot,
        color: "var(--accent)",
        label: entryNum && Math.abs(entryNum - pivot) / pivot < 0.01 ? "Pivot/Entry" : "Pivot",
        style: "dotted",
      });
    }
    return lines;
  }, [stopNum, targetNum, entryNum, pivot]);

  return (
    <div className="space-y-4 p-4">
      {/* Chart */}
      {candles.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border">
          <PriceChart
            data={candles}
            lines={chartLines}
            overlays={chartOverlays}
            height={400}
            showVolume
            visibleBars={90}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 bg-muted/15 px-3 py-1.5 text-[10px] text-muted-foreground">
            {sma50 != null && (
              <span>SMA50 <span className="font-semibold tabular-nums text-foreground">{formatCurrency(sma50)}</span></span>
            )}
            {sma200 != null && (
              <span>SMA200 <span className="font-semibold tabular-nums text-foreground">{formatCurrency(sma200)}</span></span>
            )}
            {pivot != null && (
              <span>Pivot <span className="font-semibold tabular-nums text-foreground">{formatCurrency(pivot)}</span></span>
            )}
            {price != null && sma50 != null && (
              <span>
                vs SMA50{" "}
                <span className={cn("font-semibold", price >= sma50 ? "text-profit" : "text-loss")}>
                  {price >= sma50 ? "above" : "below"}
                </span>
              </span>
            )}
          </div>
        </div>
      )}
      {chartLoading && <div className="h-[400px] rounded-xl animate-shimmer bg-muted/30" />}

      {/* Analysis */}
      {c.explanation && (
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="flex items-center gap-2 border-b border-border/50 bg-muted/20 px-3 py-2">
            <Brain className="h-3.5 w-3.5 text-accent" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Analysis</span>
          </div>
          <div className="p-3">
            <p className="text-sm leading-relaxed text-foreground/85">{c.explanation}</p>
          </div>
        </div>
      )}

      {/* Score breakdown */}
      <div className="rounded-xl border border-border p-4">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Score breakdown</p>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          {[
            { label: "Base", value: c.baseScore ?? 0, max: 55, display: `${c.baseScore ?? "–"}/55`, color: "bg-accent/80" },
            { label: "Composite", value: c.score, max: 100, display: String(c.score), color: "bg-foreground/70" },
            { label: "SEPA", value: c.sepaPassCount ?? 0, max: 8, display: c.sepaPassCount != null ? `${c.sepaPassCount}/8` : "–", color: "bg-profit/80" },
            { label: "RS", value: c.relativeStrength ?? 0, max: 100, display: c.relativeStrength != null ? String(c.relativeStrength) : "–", color: "bg-regime-moderate/80" },
          ].map((s) => (
            <div key={s.label}>
              <span className="text-muted-foreground">{s.label}</span>
              <p className={cn("font-bold tabular-nums", s.label === "Composite" && scoreColor(c.score))}>{s.display}</p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full", s.color)} style={{ width: `${Math.min(100, (s.value / s.max) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
          <span>TV <span className="font-semibold text-foreground">{c.tvConsensus ?? "–"}</span></span>
          <span>Volume <span className="font-semibold text-foreground">{c.volumeSignal ?? "–"}</span></span>
        </div>
      </div>
    </div>
  );
}
