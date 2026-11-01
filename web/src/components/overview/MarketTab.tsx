"use client";

import { MarketMoversPanel } from "./MarketMoversPanel";
import { NewsFeed } from "./NewsFeed";
import { useMarketClock } from "@/lib/hooks/use-market-clock";
import { Card, CardTitle } from "@/components/ui/Card";
import { Calendar, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export function MarketTab() {
  const { data: clock } = useMarketClock();

  return (
    <div className="h-full overflow-hidden grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
      {/* Left: Movers + Calendar */}
      <div className="flex flex-col gap-4 overflow-y-auto min-h-0">
        <MarketMoversPanel />

        {/* Market clock detail */}
        {clock && (
          <Card variant="glass">
            <CardTitle>
              <Calendar className="h-3.5 w-3.5 inline mr-1.5" />
              Market Schedule
            </CardTitle>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <span
                  className={cn(
                    "font-semibold",
                    clock.is_open ? "text-profit" : "text-muted-foreground"
                  )}
                >
                  {clock.is_open ? "Open" : "Closed"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  {clock.is_open ? "Closes at" : "Next open"}
                </span>
                <span className="font-medium tabular-nums">
                  {new Date(
                    clock.is_open ? clock.next_close : clock.next_open
                  ).toLocaleString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZoneName: "short",
                  })}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Server time</span>
                <span className="font-medium tabular-nums text-muted-foreground">
                  {new Date(clock.timestamp).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                    second: "2-digit",
                    timeZoneName: "short",
                  })}
                </span>
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* Right: News feed — scrolls independently */}
      <div className="overflow-y-auto min-h-0">
        <NewsFeed />
      </div>
    </div>
  );
}
