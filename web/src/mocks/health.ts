import type {
  ServiceStatus,
  DataFreshness,
  CronJobStatus,
} from "@/types/trading";

export const mockServices: ServiceStatus[] = [
  {
    name: "IBKR Gateway",
    status: "HEALTHY",
    lastCheck: "2026-10-31T21:29:30Z",
    responseTimeMs: 45,
  },
  {
    name: "PostgreSQL",
    status: "HEALTHY",
    lastCheck: "2026-10-31T21:29:45Z",
    responseTimeMs: 3,
  },
  {
    name: "Redis",
    status: "HEALTHY",
    lastCheck: "2026-10-31T21:29:45Z",
    responseTimeMs: 1,
  },
  {
    name: "Hermes Agent",
    status: "HEALTHY",
    lastCheck: "2026-10-31T21:29:00Z",
    responseTimeMs: 120,
  },
  {
    name: "Momentum MCP",
    status: "HEALTHY",
    lastCheck: "2026-10-31T21:28:00Z",
    responseTimeMs: 250,
  },
];

export const mockDataFreshness: DataFreshness[] = [
  {
    source: "IBKR",
    dataType: "Quotes",
    lastUpdated: "2026-10-31T21:29:58Z",
    maxAgeSeconds: 60,
    currentAgeSeconds: 2,
    isFresh: true,
  },
  {
    source: "IBKR",
    dataType: "Account",
    lastUpdated: "2026-10-31T21:28:00Z",
    maxAgeSeconds: 300,
    currentAgeSeconds: 120,
    isFresh: true,
  },
  {
    source: "Momentum MCP",
    dataType: "Breadth",
    lastUpdated: "2026-10-31T21:29:15Z",
    maxAgeSeconds: 300,
    currentAgeSeconds: 45,
    isFresh: true,
  },
];

export const mockCronJobs: CronJobStatus[] = [
  {
    name: "Morning Briefing",
    schedule: "15 9 * * 1-5",
    lastRun: "2026-10-31T09:15:02Z",
    nextRun: "2026-11-03T09:15:00Z",
    lastResult: "SUCCESS",
  },
  {
    name: "EOD Reconciliation",
    schedule: "30 16 * * 1-5",
    lastRun: "2026-10-30T16:30:01Z",
    nextRun: "2026-10-31T16:30:00Z",
    lastResult: "SUCCESS",
  },
  {
    name: "Stop Verification",
    schedule: "*/1 9-16 * * 1-5",
    lastRun: "2026-10-31T21:29:05Z",
    nextRun: "2026-10-31T21:30:05Z",
    lastResult: "SUCCESS",
  },
];
