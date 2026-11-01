"use client";

import {
  CheckCircle2,
  Activity,
  Database,
  Server,
  Cpu,
  BarChart3,
  HeartPulse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { TimeAgo } from "@/components/ui/TimeAgo";
import { Skeleton, CardSkeleton, TableRowSkeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { useHealthServices } from "@/lib/hooks/use-health";
import type { ServiceHealth } from "@/types/trading";

interface HealthServicesResponse {
  services: {
    name: string;
    status: "UP" | "DOWN" | "DEGRADED";
    latencyMs: number;
    lastChecked: string;
    message?: string;
  }[];
  freshness: {
    source: string;
    lastUpdated: string;
    maxAgeSeconds: number;
    isStale: boolean;
  }[];
  crons: {
    name: string;
    lastRun: string | null;
    nextRun: string;
    lastResult: "OK" | "ERROR" | "UNKNOWN";
    intervalSeconds: number;
  }[];
}

function mapServiceStatus(apiStatus: "UP" | "DOWN" | "DEGRADED"): ServiceHealth {
  switch (apiStatus) {
    case "UP": return "HEALTHY";
    case "DOWN": return "DOWN";
    case "DEGRADED": return "DEGRADED";
    default: return "UNKNOWN";
  }
}

function mapCronResult(apiResult: string): "SUCCESS" | "FAILURE" | "RUNNING" | "NEVER_RUN" {
  switch (apiResult) {
    case "OK": return "SUCCESS";
    case "ERROR": return "FAILURE";
    case "UNKNOWN": return "NEVER_RUN";
    default: return "NEVER_RUN";
  }
}

function formatInterval(seconds: number): string {
  if (seconds < 60) return `every ${seconds}s`;
  if (seconds < 3600) return `every ${Math.round(seconds / 60)}m`;
  return `every ${Math.round(seconds / 3600)}h`;
}

const healthBadge: Record<
  ServiceHealth,
  { label: string; color: string; bg: string }
> = {
  HEALTHY: { label: "Healthy", color: "text-green-500", bg: "bg-green-500/10" },
  DEGRADED: {
    label: "Degraded",
    color: "text-amber-500",
    bg: "bg-amber-500/10",
  },
  DOWN: { label: "Down", color: "text-red-500", bg: "bg-red-500/10" },
  UNKNOWN: {
    label: "Unknown",
    color: "text-muted-foreground",
    bg: "bg-muted",
  },
};

const serviceIcons: Record<string, typeof Server> = {
  "IBKR Gateway": Activity,
  PostgreSQL: Database,
  Redis: Server,
  "Hermes Agent": Cpu,
  "Momentum MCP": BarChart3,
};

const cronResultConfig: Record<
  string,
  { label: string; color: string; bg: string; pulse?: boolean }
> = {
  SUCCESS: { label: "Success", color: "text-green-500", bg: "bg-green-500/10" },
  FAILURE: { label: "Failure", color: "text-red-500", bg: "bg-red-500/10" },
  RUNNING: {
    label: "Running",
    color: "text-amber-500",
    bg: "bg-amber-500/10",
    pulse: true,
  },
  NEVER_RUN: {
    label: "Never Run",
    color: "text-muted-foreground",
    bg: "bg-muted",
  },
};

function HealthLoadingSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <div>
        <Skeleton className="mb-3 h-4 w-20" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
      <div>
        <Skeleton className="mb-3 h-4 w-32" />
        <div className="rounded-xl border border-border bg-card p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {Array.from({ length: 6 }).map((_, i) => (
                  <th key={i} className="px-4 py-3">
                    <Skeleton className="h-3 w-16" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 3 }).map((_, i) => (
                <TableRowSkeleton key={i} cols={6} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function HealthPage() {
  const { data, error, isLoading } = useHealthServices() as {
    data: HealthServicesResponse | undefined;
    error: Error | undefined;
    isLoading: boolean;
  };

  if (isLoading) return <HealthLoadingSkeleton />;

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">System Health</h1>
        <EmptyState
          icon={HeartPulse}
          title="Failed to load health data"
          description={error.message || "An error occurred while fetching health data."}
        />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">System Health</h1>
        <EmptyState
          icon={HeartPulse}
          title="No health data available"
          description="Health monitoring data is not available yet."
        />
      </div>
    );
  }

  const services = data.services.map((s) => ({
    name: s.name,
    status: mapServiceStatus(s.status),
    responseTimeMs: s.latencyMs,
    lastCheck: s.lastChecked,
    message: s.message,
  }));

  const freshness = data.freshness.map((f) => {
    const lastUpdatedMs = new Date(f.lastUpdated).getTime();
    const currentAgeSeconds = Math.round((Date.now() - lastUpdatedMs) / 1000);
    return {
      source: f.source,
      dataType: f.source,
      lastUpdated: f.lastUpdated,
      maxAgeSeconds: f.maxAgeSeconds,
      currentAgeSeconds,
      isFresh: !f.isStale,
    };
  });

  const crons = data.crons.map((c) => ({
    name: c.name,
    schedule: formatInterval(c.intervalSeconds),
    lastRun: c.lastRun,
    nextRun: c.nextRun,
    lastResult: mapCronResult(c.lastResult),
  }));

  const allHealthy = services.every((s) => s.status === "HEALTHY");

  return (
    <div className="space-y-6">
      {/* Title */}
      <h1 className="text-2xl font-bold">System Health</h1>

      {/* Overall status banner */}
      <div
        className={cn(
          "flex items-center gap-3 rounded-xl border px-5 py-4",
          allHealthy
            ? "border-green-500/30 bg-green-500/5"
            : "border-red-500/30 bg-red-500/5"
        )}
      >
        <CheckCircle2
          className={cn(
            "h-5 w-5",
            allHealthy ? "text-green-500" : "text-red-500"
          )}
        />
        <span
          className={cn(
            "font-semibold",
            allHealthy ? "text-green-500" : "text-red-500"
          )}
        >
          {allHealthy ? "All Systems Operational" : "System Issues Detected"}
        </span>
      </div>

      {/* Services grid */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">
          Services
        </h2>
        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">No services configured.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => {
              const badge = healthBadge[service.status];
              const Icon = serviceIcons[service.name] ?? Server;

              return (
                <Card key={service.name} className="p-4">
                  <div className="flex items-center gap-3">
                    <div className="rounded-lg bg-muted p-2">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{service.name}</p>
                      <span
                        className={cn(
                          "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
                          badge.bg,
                          badge.color
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {service.responseTimeMs != null
                        ? `${service.responseTimeMs}ms`
                        : "\u2014"}
                    </span>
                    <TimeAgo timestamp={service.lastCheck} />
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Data Freshness table */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">
          Data Freshness
        </h2>
        {freshness.length === 0 ? (
          <p className="text-sm text-muted-foreground">No freshness data available.</p>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Data Type</th>
                  <th className="px-4 py-3 font-medium">Last Updated</th>
                  <th className="px-4 py-3 font-medium text-right">Max Age</th>
                  <th className="px-4 py-3 font-medium text-right">
                    Current Age
                  </th>
                  <th className="px-4 py-3 font-medium text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {freshness.map((row) => (
                  <tr key={`${row.source}-${row.dataType}`}>
                    <td className="px-4 py-3 font-medium">{row.source}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.dataType}
                    </td>
                    <td className="px-4 py-3">
                      <TimeAgo timestamp={row.lastUpdated} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.maxAgeSeconds}s
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.currentAgeSeconds}s
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={cn(
                          "inline-block h-2.5 w-2.5 rounded-full",
                          row.isFresh ? "bg-green-500" : "bg-red-500"
                        )}
                        title={row.isFresh ? "Fresh" : "Stale"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {/* Cron Jobs table */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">
          Cron Jobs
        </h2>
        {crons.length === 0 ? (
          <p className="text-sm text-muted-foreground">No cron jobs configured.</p>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Job</th>
                  <th className="px-4 py-3 font-medium">Schedule</th>
                  <th className="px-4 py-3 font-medium">Last Run</th>
                  <th className="px-4 py-3 font-medium">Next Run</th>
                  <th className="px-4 py-3 font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {crons.map((job) => {
                  const result = cronResultConfig[job.lastResult] ?? cronResultConfig.NEVER_RUN;
                  return (
                    <tr key={job.name}>
                      <td className="px-4 py-3 font-medium">{job.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {job.schedule}
                      </td>
                      <td className="px-4 py-3">
                        {job.lastRun ? (
                          <TimeAgo timestamp={job.lastRun} />
                        ) : (
                          <span className="text-muted-foreground">{"\u2014"}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <TimeAgo timestamp={job.nextRun} />
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                            result.bg,
                            result.color,
                            result.pulse && "animate-pulse"
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              result.color.replace("text-", "bg-")
                            )}
                          />
                          {result.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
}
