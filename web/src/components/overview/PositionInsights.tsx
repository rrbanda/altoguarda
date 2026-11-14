"use client";

import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  TrendingUp,
  Clock,
  ShieldCheck,
  ShieldAlert,
  ArrowUp,
  Bot,
} from "lucide-react";

export interface InsightPosition {
  symbol: string;
  currentPrice: number;
  currentStop: number;
  avgEntryPrice: number;
  targetPrice: number;
  rMultiple: number;
  stopMethod: string;
  daysHeld: number;
  timeStopDays: number;
}

interface PositionInsightsProps {
  positions: InsightPosition[];
  heatCurrent: number;
  heatMax: number;
}

interface Insight {
  symbol: string;
  severity: "critical" | "warning" | "info" | "success";
  icon: React.ElementType;
  title: string;
  detail: string;
}

function deriveInsights(
  positions: InsightPosition[],
  heatCurrent: number,
  heatMax: number
): Insight[] {
  const insights: Insight[] = [];

  for (const pos of positions) {

    // Missing stop — CRITICAL
    if (pos.currentStop <= 0) {
      insights.push({
        symbol: pos.symbol,
        severity: "critical",
        icon: ShieldAlert,
        title: `Missing stop: ${pos.symbol}`,
        detail: `No confirmed stop-loss order. This is a priority-1 risk.`,
      });
    }

    // Time stop approaching
    if (pos.timeStopDays > 0 && pos.daysHeld > 0) {
      const remaining = pos.timeStopDays - pos.daysHeld;
      if (remaining <= 0) {
        insights.push({
          symbol: pos.symbol,
          severity: "warning",
          icon: Clock,
          title: `Time stop expired: ${pos.symbol}`,
          detail: `Held ${pos.daysHeld} days (limit: ${pos.timeStopDays}). Consider exiting if not profitable.`,
        });
      } else if (remaining <= 3) {
        insights.push({
          symbol: pos.symbol,
          severity: "warning",
          icon: Clock,
          title: `Time stop in ${remaining}d: ${pos.symbol}`,
          detail: `Day ${pos.daysHeld} of ${pos.timeStopDays}. Plan exit or extension.`,
        });
      }
    }

    // Trailing stop candidate (profitable by 1R+)
    if (
      pos.rMultiple >= 1.0 &&
      pos.stopMethod === "INITIAL" &&
      pos.currentStop > 0
    ) {
      const stopDistancePct =
        ((pos.currentPrice - pos.currentStop) / pos.currentPrice) * 100;
      insights.push({
        symbol: pos.symbol,
        severity: "info",
        icon: TrendingUp,
        title: `Trail stop candidate: ${pos.symbol}`,
        detail: `At ${pos.rMultiple.toFixed(1)}R profit. Current stop is ${stopDistancePct.toFixed(1)}% away. Consider trailing.`,
      });
    }

    // Breakeven stop suggestion (profitable 0.5-1R, still on initial stop)
    if (
      pos.rMultiple >= 0.5 &&
      pos.rMultiple < 1.0 &&
      pos.stopMethod === "INITIAL"
    ) {
      insights.push({
        symbol: pos.symbol,
        severity: "info",
        icon: ArrowUp,
        title: `Breakeven stop: ${pos.symbol}`,
        detail: `At ${pos.rMultiple.toFixed(1)}R. Consider moving stop to breakeven ($${pos.avgEntryPrice.toFixed(2)}).`,
      });
    }

    // Approaching stop (price within 2% of stop)
    if (pos.currentStop > 0) {
      const distToStop =
        ((pos.currentPrice - pos.currentStop) / pos.currentPrice) * 100;
      if (distToStop > 0 && distToStop < 2) {
        insights.push({
          symbol: pos.symbol,
          severity: "warning",
          icon: AlertTriangle,
          title: `Near stop: ${pos.symbol}`,
          detail: `Price is ${distToStop.toFixed(1)}% from stop at $${pos.currentStop.toFixed(2)}. Prepare for potential exit.`,
        });
      }
    }

    // Extended position (far from target but still profitable)
    if (pos.rMultiple >= 2.5 && pos.targetPrice > 0) {
      const distToTarget =
        ((pos.targetPrice - pos.currentPrice) / pos.currentPrice) * 100;
      if (distToTarget < 2) {
        insights.push({
          symbol: pos.symbol,
          severity: "success",
          icon: TrendingUp,
          title: `Near target: ${pos.symbol}`,
          detail: `${distToTarget.toFixed(1)}% from target at $${pos.targetPrice.toFixed(2)}. Consider partial profit-taking.`,
        });
      }
    }

    // Confirmed stops
    if (pos.currentStop > 0 && pos.stopMethod === "TRAILING") {
      insights.push({
        symbol: pos.symbol,
        severity: "success",
        icon: ShieldCheck,
        title: `Trailing active: ${pos.symbol}`,
        detail: `Stop trailing at $${pos.currentStop.toFixed(2)} (${pos.stopMethod.toLowerCase()}).`,
      });
    }
  }

  // Portfolio-level insights
  const heatPct = heatMax > 0 ? (heatCurrent / heatMax) * 100 : 0;
  if (heatPct > 80) {
    insights.push({
      symbol: "PORTFOLIO",
      severity: "warning",
      icon: AlertTriangle,
      title: "High portfolio heat",
      detail: `Heat at ${heatCurrent.toFixed(1)}% of ${heatMax.toFixed(1)}% limit (${heatPct.toFixed(0)}% used). No new entries recommended.`,
    });
  }

  // Sort: critical first, then warning, info, success
  const order = { critical: 0, warning: 1, info: 2, success: 3 };
  insights.sort((a, b) => order[a.severity] - order[b.severity]);

  return insights;
}

const severityStyles = {
  critical: {
    border: "border-red-500/30",
    bg: "bg-red-500/5",
    iconColor: "text-red-500",
    dot: "bg-red-500",
  },
  warning: {
    border: "border-amber-500/30",
    bg: "bg-amber-500/5",
    iconColor: "text-amber-500",
    dot: "bg-amber-500",
  },
  info: {
    border: "border-accent/30",
    bg: "bg-accent/5",
    iconColor: "text-accent",
    dot: "bg-accent",
  },
  success: {
    border: "border-green-500/30",
    bg: "bg-green-500/5",
    iconColor: "text-green-500",
    dot: "bg-green-500",
  },
};

export function PositionInsights({
  positions,
  heatCurrent,
  heatMax,
}: PositionInsightsProps) {
  const insights = positions.length > 0
    ? deriveInsights(positions, heatCurrent, heatMax)
    : [];

  if (insights.length === 0) {
    return (
      <Card variant="glass" className="p-0 overflow-hidden h-full" noHover>
        <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
          <Bot className="h-3.5 w-3.5 text-accent" />
          <span className="text-xs font-semibold">Position Insights</span>
        </div>
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-profit">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span className="font-medium">
            {positions.length === 0
              ? "No open positions"
              : "All positions healthy — no actions needed"}
          </span>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="glass" className="p-0 overflow-hidden h-full" noHover>
      <div className="px-4 py-2.5 border-b border-border flex items-center gap-2">
        <Bot className="h-3.5 w-3.5 text-accent" />
        <span className="text-xs font-semibold">AI Position Insights</span>
        <span className="ml-auto text-[10px] text-muted-foreground">
          {insights.filter((i) => i.severity === "critical" || i.severity === "warning").length} actions
        </span>
      </div>
      <div className="divide-y divide-border max-h-[240px] overflow-y-auto">
        {insights.map((insight, i) => {
          const style = severityStyles[insight.severity];
          const Icon = insight.icon;
          return (
            <div
              key={`${insight.symbol}-${i}`}
              className={cn("flex items-start gap-2.5 px-4 py-2.5", style.bg)}
            >
              <Icon className={cn("h-3.5 w-3.5 mt-0.5 shrink-0", style.iconColor)} />
              <div className="min-w-0">
                <p className="text-xs font-medium">{insight.title}</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {insight.detail}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
