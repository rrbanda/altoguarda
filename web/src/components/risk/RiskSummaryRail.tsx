"use client";

import { formatCurrency, formatPct } from "@/lib/utils";
import { RiskMetricCard } from "./RiskMetricCard";
import type { RiskResponse } from "@/lib/hooks/use-risk";

interface Props {
  data: RiskResponse;
}

function barStatus(ratio: number): "ok" | "warning" | "critical" {
  if (ratio >= 1) return "critical";
  if (ratio >= 0.75) return "warning";
  return "ok";
}

export function RiskSummaryRail({ data }: Props) {
  const { summary } = data;

  const heatRatio = summary.heatLimit > 0 ? summary.heat / summary.heatLimit : 0;
  const dailyLossRatio = summary.dailyLossLimitPct > 0
    ? Math.abs(summary.dailyPnlPct) / summary.dailyLossLimitPct
    : 0;
  const drawdownRatio = summary.drawdownHardStopPct > 0
    ? summary.drawdownPct / summary.drawdownHardStopPct
    : 0;
  const posRatio = summary.maxPositions > 0
    ? summary.positionCount / summary.maxPositions
    : 0;

  const slotsOpen = Math.max(0, summary.maxPositions - summary.positionCount);

  return (
    <div className="risk-desk__rail">
      <RiskMetricCard
        label="Portfolio Heat"
        value={`${(summary.heat * 100).toFixed(1)}%`}
        sub={`of ${(summary.heatLimit * 100).toFixed(1)}% limit`}
        barPct={heatRatio * 100}
        barStatus={barStatus(heatRatio)}
      />

      <RiskMetricCard
        label="Daily P&L"
        value={formatCurrency(summary.dailyPnl)}
        sub={`${summary.dailyPnlPct >= 0 ? "+" : ""}${formatPct(summary.dailyPnlPct * 100)} · limit ${formatPct(summary.dailyLossLimitPct * 100)}`}
        barPct={summary.dailyPnl < 0 ? dailyLossRatio * 100 : 0}
        barStatus={barStatus(dailyLossRatio)}
      />

      <RiskMetricCard
        label="Drawdown"
        value={formatPct(summary.drawdownPct * 100)}
        sub={`pause ${formatPct(summary.drawdownPausePct * 100)} · stop ${formatPct(summary.drawdownHardStopPct * 100)}`}
        barPct={drawdownRatio * 100}
        barStatus={barStatus(drawdownRatio)}
        markers={[
          { pct: summary.drawdownHardStopPct > 0 ? (summary.drawdownPausePct / summary.drawdownHardStopPct) * 100 : 60 },
        ]}
      />

      <RiskMetricCard
        label="Positions"
        value={`${summary.positionCount} / ${summary.maxPositions}`}
        sub={`${slotsOpen} slot${slotsOpen !== 1 ? "s" : ""} open`}
        barPct={posRatio * 100}
        barStatus={barStatus(posRatio)}
      />

      <RiskMetricCard
        label="Buying Power"
        value={formatCurrency(summary.buyingPower)}
        sub={summary.unsettledCash > 0 ? `${formatCurrency(summary.unsettledCash)} unsettled` : `${formatCurrency(summary.cash)} cash`}
      />

      <RiskMetricCard
        label="Next Trade Budget"
        value={formatCurrency(summary.nextTradeBudget)}
        sub={`${formatPct(summary.nextTradeRiskPct * 100)} of equity`}
      />
    </div>
  );
}
