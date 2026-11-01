"use client";

import type { Alert } from "@/types/trading";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { AlertTriangle, Info, AlertOctagon, ArrowRight } from "lucide-react";

interface AlertFeedProps {
  alerts: Alert[];
  maxItems?: number;
}

function SeverityIcon({ severity }: { severity: string }) {
  switch (severity) {
    case "CRITICAL":
      return <AlertOctagon className="h-4 w-4 text-loss" />;
    case "WARNING":
      return <AlertTriangle className="h-4 w-4 text-regime-moderate" />;
    default:
      return <Info className="h-4 w-4 text-muted-foreground" />;
  }
}

export function AlertFeed({ alerts, maxItems = 5 }: AlertFeedProps) {
  const recentAlerts = alerts.slice(0, maxItems);

  return (
    <Card className="p-0 overflow-hidden">
      <CardHeader className="px-6 pt-5 pb-0">
        <CardTitle>Recent Alerts</CardTitle>
        <Link
          href="/alerts"
          className="flex items-center gap-1 text-[11px] font-medium text-accent hover:text-accent-hover transition-colors"
        >
          View all
          <ArrowRight className="h-3 w-3" />
        </Link>
      </CardHeader>

      <div className="mt-3 divide-y divide-border">
        {recentAlerts.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-muted-foreground">
            No recent alerts
          </div>
        ) : (
          recentAlerts.map((alert) => (
            <div
              key={alert.id}
              className={cn(
                "flex items-start gap-3 px-6 py-3 transition-colors hover:bg-muted/30",
                !alert.acknowledged && "bg-accent/[0.03]"
              )}
            >
              <div className="mt-0.5">
                <SeverityIcon severity={alert.severity} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{alert.title}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {alert.message}
                </p>
              </div>
              <TimeAgo
                timestamp={alert.createdAt}
                className="shrink-0 text-[11px] text-muted-foreground tabular-nums"
              />
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
