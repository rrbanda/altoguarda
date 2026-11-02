"use client";

import { Card, CardTitle } from "@/components/ui/Card";
import { useTradeUpdates } from "@/lib/hooks/use-trade-updates";
import { cn } from "@/lib/utils";
import { Radio, CheckCircle, XCircle, Clock, AlertTriangle, WifiOff } from "lucide-react";

const EVENT_CONFIG: Record<string, { icon: typeof CheckCircle; color: string; label: string }> = {
  fill: { icon: CheckCircle, color: "text-gain", label: "Filled" },
  partial_fill: { icon: Clock, color: "text-amber-500", label: "Partial Fill" },
  new: { icon: Radio, color: "text-accent", label: "New" },
  canceled: { icon: XCircle, color: "text-muted-foreground", label: "Canceled" },
  expired: { icon: Clock, color: "text-muted-foreground", label: "Expired" },
  rejected: { icon: AlertTriangle, color: "text-loss", label: "Rejected" },
  replaced: { icon: Radio, color: "text-accent", label: "Replaced" },
  done_for_day: { icon: Clock, color: "text-muted-foreground", label: "Done for Day" },
};

const STATUS_DISPLAY: Record<string, { color: string; dotColor: string; label: string }> = {
  connected: { color: "text-gain", dotColor: "bg-gain animate-pulse", label: "Connected" },
  connecting: { color: "text-amber-500", dotColor: "bg-amber-500 animate-pulse", label: "Connecting..." },
  disconnected: { color: "text-muted-foreground", dotColor: "bg-muted-foreground", label: "Disconnected" },
  unavailable: { color: "text-muted-foreground", dotColor: "bg-amber-500/60", label: "Market Closed" },
};

export function TradeUpdatesPanel() {
  const { updates, status } = useTradeUpdates(30);
  const display = STATUS_DISPLAY[status] ?? STATUS_DISPLAY.disconnected;

  return (
    <Card variant="glass" className="p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Radio className={cn("h-4 w-4", display.color)} />
          <CardTitle className="text-xs">Live Trade Updates</CardTitle>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn("h-1.5 w-1.5 rounded-full", display.dotColor)} />
          <span className="text-[10px] text-muted-foreground">{display.label}</span>
        </div>
      </div>

      {updates.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-6 gap-2">
          {status === "unavailable" ? (
            <>
              <WifiOff className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground text-center">
                Trade stream activates during market hours
              </p>
              <p className="text-[10px] text-muted-foreground/60 text-center">
                Orders, fills, and cancellations will appear here in real time
              </p>
            </>
          ) : status === "connected" ? (
            <p className="text-sm text-muted-foreground">
              Waiting for trade events...
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Connecting to trade stream...
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1 flex-1 overflow-y-auto">
          {updates.map((update, i) => {
            const config = EVENT_CONFIG[update.event] ?? {
              icon: Radio,
              color: "text-muted-foreground",
              label: update.event,
            };
            const Icon = config.icon;

            return (
              <div
                key={`${update.order.brokerOrderId}-${i}`}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/30 transition-colors"
              >
                <Icon className={cn("h-3.5 w-3.5 flex-shrink-0", config.color)} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className={cn("font-medium", config.color)}>
                      {config.label}
                    </span>
                    <span className="font-semibold">
                      {update.order.symbol}
                    </span>
                    <span className="text-muted-foreground uppercase text-[10px]">
                      {update.order.side}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs tabular-nums">
                  {update.price && (
                    <span className="font-medium">
                      ${parseFloat(update.price).toFixed(2)}
                    </span>
                  )}
                  {update.qty && (
                    <span className="text-muted-foreground ml-1">
                      ×{update.qty}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
