"use client";

import { useState, useCallback } from "react";
import { AlertTriangle, Info, Check, ExternalLink, Bell } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { useAlerts } from "@/lib/hooks/use-alerts";
import type { Alert, AlertSeverity } from "@/types/trading";

const severityConfig: Record<
  AlertSeverity,
  { icon: typeof AlertTriangle; color: string; bg: string }
> = {
  CRITICAL: {
    icon: AlertTriangle,
    color: "text-red-500",
    bg: "bg-red-500/10",
  },
  WARNING: {
    icon: AlertTriangle,
    color: "text-amber-500",
    bg: "bg-amber-500/10",
  },
  INFO: {
    icon: Info,
    color: "text-blue-500",
    bg: "bg-blue-500/10",
  },
};

const filterPills: { label: string; value: AlertSeverity | "ALL" }[] = [
  { label: "All", value: "ALL" },
  { label: "Critical", value: "CRITICAL" },
  { label: "Warning", value: "WARNING" },
  { label: "Info", value: "INFO" },
];

/* ── Skeletons ───────────────────────────────────────────────────── */

function AlertRowSkeleton() {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-border p-4">
      <Skeleton className="mt-0.5 h-7 w-7 rounded-md" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-3 w-72" />
        <Skeleton className="h-3 w-24" />
      </div>
      <Skeleton className="h-5 w-5 rounded" />
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────────────────── */

export default function AlertsPage() {
  const { data, error, isLoading, mutate } = useAlerts();
  const [activeFilter, setActiveFilter] = useState<AlertSeverity | "ALL">(
    "ALL"
  );

  const allAlerts: Alert[] = data?.alerts ?? [];

  const filtered =
    activeFilter === "ALL"
      ? allAlerts
      : allAlerts.filter((a) => a.severity === activeFilter);

  const unreadCount = filtered.filter((a) => !a.acknowledged).length;
  const unreadAlerts = filtered.filter((a) => !a.acknowledged);
  const readAlerts = filtered.filter((a) => a.acknowledged);

  const handleAcknowledge = useCallback(
    async (id: number) => {
      await fetch(`/api/alerts/${id}/acknowledge`, { method: "POST" });
      mutate();
    },
    [mutate],
  );

  function renderAlert(alert: Alert) {
    const config = severityConfig[alert.severity];
    const Icon = config.icon;
    const isAcked = alert.acknowledged;

    return (
      <div
        key={alert.id}
        className={cn(
          "flex items-start gap-3 rounded-lg border border-border p-4 transition-opacity",
          isAcked && "opacity-50"
        )}
      >
        <div className={cn("mt-0.5 rounded-md p-1.5", config.bg)}>
          <Icon className={cn("h-4 w-4", config.color)} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">
              {alert.title}
            </span>
            {alert.symbol && (
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                {alert.symbol}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {alert.message}
          </p>
          <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
            <TimeAgo timestamp={alert.createdAt} />
            {alert.actionLabel && alert.actionHref && (
              <Link
                href={alert.actionHref}
                className="inline-flex items-center gap-1 text-accent hover:underline"
              >
                {alert.actionLabel}
                <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>

        {!isAcked && (
          <button
            onClick={() => handleAcknowledge(alert.id)}
            className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-border transition-colors hover:border-accent"
            aria-label="Acknowledge"
          />
        )}
        {isAcked && (
          <div className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-accent bg-accent text-white">
            <Check className="h-3 w-3" />
          </div>
        )}
      </div>
    );
  }

  /* ── Loading ──────────────────────────────────────────────── */

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <div className="flex gap-2">
          {filterPills.map((p) => (
            <Skeleton key={p.value} className="h-8 w-20 rounded-full" />
          ))}
        </div>
        <Card className="space-y-2 p-4">
          <AlertRowSkeleton />
          <AlertRowSkeleton />
          <AlertRowSkeleton />
          <AlertRowSkeleton />
        </Card>
      </div>
    );
  }

  /* ── Error ────────────────────────────────────────────────── */

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Alerts</h1>
        <EmptyState
          icon={AlertTriangle}
          title="Failed to load alerts"
          description={error.message ?? "An unexpected error occurred. Please try again."}
        />
      </div>
    );
  }

  /* ── Empty ────────────────────────────────────────────────── */

  if (allAlerts.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Alerts</h1>
        <EmptyState
          icon={Bell}
          title="All clear"
          description="You're all caught up. Alerts for order fills, watchlist triggers, risk warnings, and system events will appear here automatically."
          mood="success"
        />
      </div>
    );
  }

  /* ── Data ──────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-bold">Alerts</h1>
        {unreadCount > 0 && (
          <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-xs font-semibold text-red-500">
            {unreadCount} unread
          </span>
        )}
      </div>

      {/* Filter pills */}
      <div className="flex gap-2">
        {filterPills.map((pill) => (
          <button
            key={pill.value}
            onClick={() => setActiveFilter(pill.value)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium transition-colors",
              activeFilter === pill.value
                ? "bg-accent text-accent-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Alert list */}
      <Card className="p-0 overflow-hidden">
        {/* Unread */}
        {unreadAlerts.length > 0 && (
          <div className="space-y-0 divide-y divide-border">
            {unreadAlerts.map((a) => (
              <div key={a.id} className="px-2 py-1 first:pt-2">
                {renderAlert(a)}
              </div>
            ))}
          </div>
        )}

        {/* Divider between unread and read */}
        {unreadAlerts.length > 0 && readAlerts.length > 0 && (
          <div className="flex items-center gap-3 px-6 py-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs font-medium text-muted-foreground">
              Earlier
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
        )}

        {/* Read */}
        {readAlerts.length > 0 && (
          <div className="space-y-0 divide-y divide-border">
            {readAlerts.map((a) => (
              <div key={a.id} className="px-2 py-1 last:pb-2">
                {renderAlert(a)}
              </div>
            ))}
          </div>
        )}

        {/* No matches for current filter */}
        {filtered.length === 0 && (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            No {activeFilter.toLowerCase()} alerts.
          </div>
        )}
      </Card>
    </div>
  );
}
