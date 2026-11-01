"use client";

import { useMarketClock } from "@/lib/hooks/use-market-clock";
import { cn } from "@/lib/utils";

export function MarketStatusBar() {
  const { data: clock, error } = useMarketClock();

  if (error || !clock) return null;

  const isOpen = clock.is_open;
  const nextEvent = isOpen ? clock.next_close : clock.next_open;
  const nextEventLabel = isOpen ? "Closes" : "Opens";

  const timeStr = nextEvent
    ? new Date(nextEvent).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : "";

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium border",
        isOpen
          ? "bg-gain/10 border-gain/20 text-gain"
          : "bg-muted/40 border-border text-muted-foreground"
      )}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          isOpen ? "bg-gain animate-pulse" : "bg-muted-foreground"
        )}
      />
      <span>{isOpen ? "Market Open" : "Market Closed"}</span>
      <span className="text-muted-foreground">•</span>
      <span>
        {nextEventLabel} {timeStr}
      </span>
    </div>
  );
}
