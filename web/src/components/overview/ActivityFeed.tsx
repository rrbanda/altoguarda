"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { useActivities } from "@/lib/hooks/use-activities";
import { cn } from "@/lib/utils";
import {
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  Scissors,
  Building2,
  RefreshCcw,
} from "lucide-react";

const ACTIVITY_ICONS: Record<string, typeof ArrowUpRight> = {
  FILL: ArrowUpRight,
  DIV: DollarSign,
  SSP: Scissors,
  MA: Building2,
  CSD: ArrowDownRight,
  CSW: ArrowUpRight,
  INT: DollarSign,
};

function formatAmount(amt: string | undefined): string {
  if (!amt) return "";
  const n = parseFloat(amt);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(Math.abs(n));
}

function formatTime(ts: string | undefined): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ActivityFeed() {
  const { data, isLoading, error } = useActivities({ pageSize: 20 });

  if (error) return null;

  const activities = data?.activities ?? [];

  return (
    <Card variant="glass" className="p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <CardTitle className="text-xs">Recent Activity</CardTitle>
        <span className="text-[10px] text-muted-foreground tabular-nums">
          {activities.length} events
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-3 h-10 rounded-lg bg-muted/20 animate-pulse"
            />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <div className="text-sm text-muted-foreground py-4 text-center">
          No recent account activity
        </div>
      ) : (
        <div className="space-y-1">
          {activities.slice(0, 15).map((a) => {
            const Icon =
              ACTIVITY_ICONS[a.activity_type] ?? RefreshCcw;
            const isFill = a.activity_type === "FILL";
            const isBuy = a.side === "buy";

            return (
              <div
                key={a.id}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/30 transition-colors"
              >
                <div
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-lg",
                    isFill
                      ? isBuy
                        ? "bg-gain/10 text-gain"
                        : "bg-loss/10 text-loss"
                      : "bg-muted/40 text-muted-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-medium">
                      {a.activity_type}
                    </span>
                    {a.symbol && (
                      <span className="font-semibold text-foreground">
                        {a.symbol}
                      </span>
                    )}
                    {isFill && a.side && (
                      <span
                        className={cn(
                          "text-[10px] font-medium uppercase",
                          isBuy ? "text-gain" : "text-loss"
                        )}
                      >
                        {a.side}
                      </span>
                    )}
                    {isFill && a.qty && (
                      <span className="text-muted-foreground">
                        ×{a.qty}
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  {isFill && a.price ? (
                    <span className="text-xs tabular-nums font-medium">
                      ${parseFloat(a.price).toFixed(2)}
                    </span>
                  ) : a.net_amount ? (
                    <span
                      className={cn(
                        "text-xs tabular-nums font-medium",
                        parseFloat(a.net_amount) >= 0
                          ? "text-gain"
                          : "text-loss"
                      )}
                    >
                      {formatAmount(a.net_amount)}
                    </span>
                  ) : null}
                  <div className="text-[10px] text-muted-foreground">
                    {formatTime(a.transaction_time || a.date)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
