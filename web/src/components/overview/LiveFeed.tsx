"use client";

import { useMemo } from "react";
import { Card, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { useTradeUpdates } from "@/lib/hooks/use-trade-updates";
import { useNews } from "@/lib/hooks/use-news";
import {
  Radio,
  ArrowRight,
  ShieldAlert,
  XCircle,
  Clock,
  Newspaper,
  RefreshCw,
} from "lucide-react";

interface FeedItem {
  id: string;
  timestamp: Date;
  icon: React.ElementType;
  iconColor: string;
  text: string;
  source: "trade" | "news";
}

const tradeEventIcons: Record<string, { icon: React.ElementType; color: string }> = {
  fill: { icon: ArrowRight, color: "text-profit" },
  partial_fill: { icon: ArrowRight, color: "text-profit" },
  new: { icon: Clock, color: "text-accent" },
  canceled: { icon: XCircle, color: "text-muted-foreground" },
  expired: { icon: XCircle, color: "text-muted-foreground" },
  rejected: { icon: ShieldAlert, color: "text-loss" },
  replaced: { icon: RefreshCw, color: "text-amber-500" },
  stopped: { icon: ShieldAlert, color: "text-loss" },
};

function formatTime(d: Date) {
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function LiveFeed() {
  const { updates, isConnected } = useTradeUpdates(20);
  const { data: newsData } = useNews({ limit: 10 });

  const items = useMemo(() => {
    const merged: FeedItem[] = [];

    for (const u of updates) {
      const mapping = tradeEventIcons[u.event] ?? {
        icon: ArrowRight,
        color: "text-muted-foreground",
      };
      const sym = u.order?.symbol ?? "???";
      const side = u.order?.side ?? "";
      const qty = u.qty ?? String(u.order?.quantity ?? "");
      const price = u.price ?? "";
      const ts = u.timestamp ? new Date(u.timestamp) : new Date();

      let text = `${u.event.toUpperCase()} ${sym}`;
      if (u.event === "fill" || u.event === "partial_fill") {
        text = `${side} ${qty} ${sym} @ $${price}`;
      } else if (u.event === "new") {
        text = `Order placed: ${side} ${qty} ${sym}`;
      } else if (u.event === "canceled") {
        text = `Canceled: ${side} ${sym}`;
      }

      merged.push({
        id: `tu-${u.execution_id ?? ts.getTime()}`,
        timestamp: ts,
        icon: mapping.icon,
        iconColor: mapping.color,
        text,
        source: "trade",
      });
    }

    for (const a of newsData?.news ?? []) {
      merged.push({
        id: `news-${a.id}`,
        timestamp: new Date(a.created_at),
        icon: Newspaper,
        iconColor: "text-muted-foreground",
        text: a.headline,
        source: "news",
      });
    }

    merged.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return merged.slice(0, 15);
  }, [updates, newsData]);

  return (
    <Card variant="glass" className="p-0 overflow-hidden h-full" noHover>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <Radio className="h-4 w-4 text-accent" />
        <CardTitle>Live Feed</CardTitle>
        <span
          className={cn(
            "ml-auto h-2 w-2 rounded-full",
            isConnected
              ? "bg-profit animate-pulse"
              : "bg-muted-foreground"
          )}
        />
      </div>

      {items.length === 0 ? (
        <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
          Waiting for updates...
        </div>
      ) : (
        <div className="max-h-[240px] overflow-y-auto divide-y divide-border/50">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 px-4 py-2"
              >
                <span className="text-[10px] text-muted-foreground tabular-nums shrink-0 w-10">
                  {formatTime(item.timestamp)}
                </span>
                <Icon className={cn("h-3.5 w-3.5 shrink-0", item.iconColor)} />
                <span className="text-xs truncate">{item.text}</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
