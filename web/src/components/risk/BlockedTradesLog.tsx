"use client";

import { ShieldX } from "lucide-react";
import { useBlockedTrades } from "@/lib/hooks/use-blocked-trades";

interface BlockedTrade {
  id: number;
  symbol: string;
  setupType: string | null;
  entryPrice: string | null;
  stopPrice: string | null;
  targetPrice: string | null;
  regime: string | null;
  heatBefore: string | null;
  heatAfter: string | null;
  heatLimit: string | null;
  reasons: string[];
  blockedAt: string;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }
  return (
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
    " " +
    d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
  );
}

function ReasonBadge({ reason }: { reason: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-loss/10 px-2 py-0.5 text-[10px] font-medium text-loss">
      {reason}
    </span>
  );
}

function BlockedTradeItem({ trade }: { trade: BlockedTrade }) {
  const entry = trade.entryPrice ? `$${parseFloat(trade.entryPrice).toFixed(2)}` : "";
  const heat = trade.heatBefore
    ? `${(parseFloat(trade.heatBefore) * 100).toFixed(1)}%`
    : null;
  const heatLimit = trade.heatLimit
    ? `${(parseFloat(trade.heatLimit) * 100).toFixed(1)}%`
    : null;

  return (
    <div className="relative border-l-2 border-loss/30 pl-4 pb-4">
      <div className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-loss/60" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{trade.symbol}</span>
            {trade.setupType && (
              <span className="text-[10px] text-muted-foreground">
                {trade.setupType}
              </span>
            )}
            {entry && (
              <span className="text-[10px] text-muted-foreground">
                @ {entry}
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {trade.reasons.map((r, i) => (
              <ReasonBadge key={i} reason={r} />
            ))}
          </div>
          {(heat || trade.regime) && (
            <div className="mt-1 flex gap-3 text-[10px] text-muted-foreground">
              {heat && heatLimit && (
                <span>
                  Heat: {heat} / {heatLimit}
                </span>
              )}
              {trade.regime && <span>Regime: {trade.regime}</span>}
            </div>
          )}
        </div>
        <span className="shrink-0 text-[10px] text-muted-foreground">
          {formatTime(trade.blockedAt)}
        </span>
      </div>
    </div>
  );
}

export function BlockedTradesLog() {
  const { data, isLoading } = useBlockedTrades(20);

  const resp = data as {
    trades?: BlockedTrade[];
    stats?: { totalBlocked: number; blockedThisWeek: number };
  } | undefined;
  const trades: BlockedTrade[] = resp?.trades ?? [];
  const stats = resp?.stats ?? { totalBlocked: 0, blockedThisWeek: 0 };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/50 bg-card p-4">
        <div className="h-4 w-40 animate-pulse rounded bg-border/40" />
        <div className="mt-4 space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-lg bg-border/20"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border/50 bg-card p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldX className="h-4 w-4 text-loss" />
          <h3 className="text-sm font-semibold">Why I Didn&apos;t Trade</h3>
        </div>
        <div className="flex gap-3 text-[10px] text-muted-foreground">
          <span>{stats.totalBlocked} total blocked</span>
          <span>{stats.blockedThisWeek} this week</span>
        </div>
      </div>

      {trades.length === 0 ? (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          No blocked trades yet. The risk gate will log entries it prevents.
        </p>
      ) : (
        <div className="mt-4 space-y-0">
          {trades.map((trade) => (
            <BlockedTradeItem key={trade.id} trade={trade} />
          ))}
        </div>
      )}
    </div>
  );
}
