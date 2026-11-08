"use client";

import { useMemo, useState } from "react";
import { cn, formatCurrency } from "@/lib/utils";
import { Sparkline } from "@/components/ui/Sparkline";
import { useQuote } from "@/lib/hooks/use-quotes";
import { useChartData } from "@/lib/hooks/use-chart-data";
import { distanceToPivotPct, resolveDisplayPrice } from "@/lib/chart/sync";
import type { DiscoverCandidate } from "@/lib/hooks/use-discover-pipeline";
import { DetailOverviewTab } from "./DetailOverviewTab";
import { DetailPlanTab } from "./DetailPlanTab";
import { DetailInfoTab } from "./DetailInfoTab";
import { DetailActionBar } from "./DetailActionBar";
import { useRegimeStrategy } from "@/lib/hooks/use-regime-strategy";

type Tab = "overview" | "plan" | "detail";

const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "plan", label: "Plan" },
  { key: "detail", label: "Detail" },
];

function scoreColor(score: number): string {
  if (score >= 80) return "text-profit";
  if (score >= 60) return "text-foreground";
  if (score >= 50) return "text-regime-moderate";
  return "text-muted-foreground";
}

function daysAgo(dateStr: string): string {
  const d = Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
  if (d === 0) return "today";
  if (d === 1) return "1d ago";
  return `${d}d ago`;
}

interface Props {
  candidate: DiscoverCandidate;
  onPromote?: () => void;
  onDemote?: () => void;
  onReject?: () => void;
  onMutate?: () => void;
}

export function MainStageDetail({
  candidate: c,
  onPromote,
  onDemote,
  onReject,
  onMutate,
}: Props) {
  const [tab, setTab] = useState<Tab>("overview");
  const { data: rs } = useRegimeStrategy();
  const { candles } = useChartData(c.symbol, 252);
  const { data: quote } = useQuote(c.symbol);

  const scanPrice = c.currentPrice ? parseFloat(c.currentPrice) : null;
  const lastClose = candles.length > 0 ? candles[candles.length - 1].close : null;
  const { price } = useMemo(
    () => resolveDisplayPrice({ quoteLast: quote?.last, lastClose, scanPrice }),
    [quote?.last, lastClose, scanPrice]
  );
  const pivot = c.pivotPrice ? parseFloat(c.pivotPrice) : null;
  const distPct = useMemo(() => distanceToPivotPct(price, pivot), [price, pivot]);

  let scoreHistory: number[] = [];
  if (c.scoreHistory) {
    try {
      scoreHistory = (JSON.parse(c.scoreHistory) as Array<{ score: number }>).map(
        (h) => h.score
      );
    } catch { /* ignore */ }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-border/60 px-5 py-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold tracking-tight">{c.symbol}</h2>
              {c.setupType && (
                <span className="rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                  {c.setupType}
                </span>
              )}
              {rs?.preferredSetupTypes && c.setupType && c.setupType !== "NONE" && c.setupType !== "SEPA" && (
                rs.preferredSetupTypes.includes(c.setupType) ? (
                  <span className="rounded-md bg-profit/10 px-1.5 py-0.5 text-[9px] font-semibold text-profit">
                    On-strategy
                  </span>
                ) : (
                  <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-500">
                    Off-strategy
                  </span>
                )
              )}
              <span className={cn(
                "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                c.stage === "ACTIONABLE" ? "bg-profit/10 text-profit" :
                c.stage === "ON_DECK" ? "bg-accent/10 text-accent" :
                "bg-muted text-muted-foreground"
              )}>
                {c.stage.replace("_", " ")}
              </span>
            </div>
            {c.companyName && (
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.companyName}</p>
            )}
          </div>

          <div className="flex items-center gap-4 text-right">
            {price != null && (
              <div>
                <p className="text-lg font-bold tabular-nums">{formatCurrency(price)}</p>
                {distPct != null && (
                  <p className={cn(
                    "text-[11px] tabular-nums",
                    distPct <= 0 ? "text-profit" : distPct <= 5 ? "text-foreground" : "text-muted-foreground"
                  )}>
                    {distPct > 0 ? "+" : ""}{distPct.toFixed(1)}% from pivot
                  </p>
                )}
              </div>
            )}
            <div className="text-center">
              <p className={cn("text-lg font-bold tabular-nums", scoreColor(c.score))}>
                {c.score}
              </p>
              {scoreHistory.length > 2 && (
                <Sparkline data={scoreHistory} height={16} color="accent" />
              )}
            </div>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
          {c.relativeStrength != null && <span>RS <span className="font-semibold text-foreground">{c.relativeStrength}</span></span>}
          {c.sepaPassCount != null && <span>SEPA <span className="font-semibold text-foreground">{c.sepaPassCount}/8</span></span>}
          {c.earningsDays != null && (
            <span>Earnings in <span className={cn("font-semibold", c.earningsDays <= 5 ? "text-regime-cautious" : "text-foreground")}>{c.earningsDays}d</span></span>
          )}
          {c.addedAt && <span>Added {daysAgo(c.addedAt)}</span>}
        </div>
      </div>

      {/* Tabs */}
      <div className="discover-tabs">
        {TABS.map((t) => (
          <button key={t.key} type="button"
            className={cn("discover-tab", tab === t.key && "discover-tab--active")}
            onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === "overview" && <DetailOverviewTab candidate={c} />}
        {tab === "plan" && <DetailPlanTab candidate={c} onMutate={onMutate} />}
        {tab === "detail" && <DetailInfoTab candidate={c} />}
      </div>

      {/* Action bar */}
      <DetailActionBar
        candidate={c}
        onPromote={onPromote}
        onDemote={onDemote}
        onReject={onReject}
        onMutate={onMutate}
      />
    </div>
  );
}
