"use client";

import { Eye, ListX, AlertTriangle } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWatchlist } from "@/lib/hooks/use-watchlist";
import type { WatchlistItem, WatchlistItemStatus, SetupType } from "@/types/trading";

/* ── DB → UI mapper ─────────────────────────────────────────────── */

interface DbWatchlistItem {
  id: number;
  symbol: string;
  companyName: string;
  setupType?: string;
  buyPoint: string | null;
  alertPrice: string | null;
  currentPrice: string | null;
  distancePct: string | null;
  notes?: string;
  addedAt: string;
  expiresAt?: string;
  status: string;
}

function mapDbWatchlistItem(item: DbWatchlistItem): WatchlistItem {
  return {
    id: item.id,
    symbol: item.symbol,
    companyName: item.companyName,
    setupType: item.setupType as SetupType | undefined,
    buyPoint: item.buyPoint != null ? parseFloat(item.buyPoint) : undefined,
    alertPrice: item.alertPrice != null ? parseFloat(item.alertPrice) : undefined,
    currentPrice: item.currentPrice != null ? parseFloat(item.currentPrice) : 0,
    distancePct: item.distancePct != null ? parseFloat(item.distancePct) : 0,
    notes: item.notes,
    addedAt: item.addedAt,
    expiresAt: item.expiresAt,
    status: item.status as WatchlistItemStatus,
  };
}

/* ── Helpers ─────────────────────────────────────────────────────── */

function setupBadgeColor(setup: SetupType): string {
  switch (setup) {
    case "VCP": return "bg-accent/10 text-accent";
    case "PULLBACK": return "bg-regime-moderate/10 text-regime-moderate";
    case "BREAKOUT": return "bg-profit/10 text-profit";
    case "PEAD": return "bg-regime-cautious/10 text-regime-cautious";
    default: return "bg-muted text-muted-foreground";
  }
}

function statusBadge(status: WatchlistItemStatus) {
  const base = "rounded-md px-2 py-0.5 text-xs font-semibold";
  switch (status) {
    case "MONITORING":
      return <span className={cn(base, "bg-muted text-muted-foreground")}>MONITORING</span>;
    case "APPROACHING":
      return <span className={cn(base, "bg-regime-moderate/10 text-regime-moderate")}>APPROACHING</span>;
    case "IN_ZONE":
      return (
        <span className={cn(base, "bg-profit/10 text-profit animate-pulse")}>
          IN ZONE
        </span>
      );
    case "TRIGGERED":
      return <span className={cn(base, "bg-accent/10 text-accent")}>TRIGGERED</span>;
    case "EXPIRED":
      return <span className={cn(base, "bg-loss/10 text-loss")}>EXPIRED</span>;
    case "REMOVED":
      return <span className={cn(base, "bg-muted text-muted-foreground line-through")}>REMOVED</span>;
    default:
      return <span className={cn(base, "bg-muted text-muted-foreground")}>{status}</span>;
  }
}

function distanceColor(pct: number): string {
  if (pct < 2) return "text-profit";
  if (pct < 5) return "text-regime-moderate";
  return "text-muted-foreground";
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/* ── Page ─────────────────────────────────────────────────────────── */

export default function WatchlistPage() {
  const { data, error, isLoading } = useWatchlist();

  const watchlist: WatchlistItem[] = (data?.watchlist ?? []).map(
    (item) => mapDbWatchlistItem(item as unknown as DbWatchlistItem),
  );

  /* ── Loading ──────────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="mt-1 h-4 w-20" />
          </div>
          <Skeleton className="ml-auto h-7 w-28 rounded-md" />
        </div>
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  {["Symbol", "Setup", "Price", "Buy Point", "Distance", "Alert", "Status", "Notes", "Added"].map(
                    (h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                <TableRowSkeleton cols={9} />
                <TableRowSkeleton cols={9} />
                <TableRowSkeleton cols={9} />
                <TableRowSkeleton cols={9} />
                <TableRowSkeleton cols={9} />
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  /* ── Error ────────────────────────────────────────────────── */

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Watchlist</h1>
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load watchlist"
          description={error.message ?? "An unexpected error occurred. Please try again."}
        />
      </div>
    );
  }

  /* ── Empty ────────────────────────────────────────────────── */

  if (watchlist.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Watchlist</h1>
          <p className="text-sm text-muted-foreground">0 items</p>
        </div>
        <EmptyState
          icon={ListX}
          title="Your watchlist is empty"
          description="When you find interesting setups in Discovery, add them here to track their price action as they approach your buy points. You'll get alerts when stocks enter the zone."
          actionLabel="Discover Setups"
          actionHref="/discover"
          secondaryLabel="Read Briefing"
          secondaryHref="/briefings"
          mood="info"
        />
      </div>
    );
  }

  /* ── Data ──────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Watchlist</h1>
          <p className="text-sm text-muted-foreground">
            {watchlist.length} item{watchlist.length !== 1 ? "s" : ""}
          </p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          <Eye className="h-3.5 w-3.5" />
          Monitoring
        </span>
      </div>

      {/* Table */}
      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {["Symbol", "Setup", "Price", "Buy Point", "Distance", "Alert", "Status", "Notes", "Added"].map(
                  (h) => (
                    <th
                      key={h}
                      className="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-muted-foreground"
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {watchlist.map((item) => (
                <tr
                  key={item.id}
                  className={cn(
                    "border-b border-border transition-colors hover:bg-muted/30",
                    item.status === "IN_ZONE" && "bg-profit/[0.04]"
                  )}
                >
                  {/* Symbol + company */}
                  <td className="px-4 py-3">
                    <span className="font-bold">{item.symbol}</span>
                    <div className="text-xs text-muted-foreground">{item.companyName}</div>
                  </td>

                  {/* Setup */}
                  <td className="px-4 py-3">
                    {item.setupType ? (
                      <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", setupBadgeColor(item.setupType))}>
                        {item.setupType}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">–</span>
                    )}
                  </td>

                  {/* Price */}
                  <td className="px-4 py-3 tabular-nums">{formatCurrency(item.currentPrice)}</td>

                  {/* Buy point */}
                  <td className="px-4 py-3 tabular-nums">
                    {item.buyPoint != null ? formatCurrency(item.buyPoint) : "–"}
                  </td>

                  {/* Distance */}
                  <td className="px-4 py-3">
                    <span className={cn("tabular-nums font-medium", distanceColor(item.distancePct))}>
                      {item.distancePct.toFixed(1)}%
                    </span>
                  </td>

                  {/* Alert price */}
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {item.alertPrice != null ? formatCurrency(item.alertPrice) : "–"}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">{statusBadge(item.status)}</td>

                  {/* Notes */}
                  <td className="max-w-[180px] truncate px-4 py-3 text-xs text-muted-foreground">
                    {item.notes ?? "–"}
                  </td>

                  {/* Added */}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {formatDate(item.addedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
