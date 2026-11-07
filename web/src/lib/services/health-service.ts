/**
 * Health Service — aggregates service status, data freshness, cron job state
 */

import { db } from "@/lib/db";
import { redis } from "@/lib/redis";
import { getBroker } from "@/lib/broker";
import { sql } from "drizzle-orm";
import { getControls, listHeartbeats, markFreshness, saveHeartbeat } from "@/lib/services/trading-controls";
import { isQuoteFeedStale, RECONCILIATION_MAX_AGE_MS } from "@/lib/trading/decision-rules";

export type ServiceStatus = "UP" | "DOWN" | "DEGRADED";

export interface ServiceHealth {
  name: string;
  status: ServiceStatus;
  latencyMs: number;
  lastChecked: string;
  message?: string;
}

export interface DataFreshnessEntry {
  source: string;
  lastUpdated: string | null;
  maxAgeSeconds: number;
  isStale: boolean;
}

export interface CronJobStatus {
  name: string;
  lastRun: string | null;
  nextRun: string | null;
  lastResult: "OK" | "ERROR" | "UNKNOWN";
  intervalSeconds: number;
}

/** Check all services */
export async function checkAllServices(): Promise<ServiceHealth[]> {
  const results = await Promise.all([
    checkDatabase(),
    checkRedis(),
    checkBroker(),
  ]);
  return results;
}

/** Get overall status from service checks */
export function getOverallStatus(services: ServiceHealth[]): ServiceStatus {
  if (services.some((s) => s.status === "DOWN")) return "DOWN";
  if (services.some((s) => s.status === "DEGRADED")) return "DEGRADED";
  return "UP";
}

async function checkDatabase(): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    return {
      name: "PostgreSQL",
      status: "UP",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
    };
  } catch (err) {
    return {
      name: "PostgreSQL",
      status: "DOWN",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
      message: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function checkRedis(): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    await redis.ping();
    return {
      name: "Redis",
      status: "UP",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
    };
  } catch (err) {
    return {
      name: "Redis",
      status: "DOWN",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
      message: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

async function checkBroker(): Promise<ServiceHealth> {
  const start = Date.now();
  try {
    const broker = getBroker();
    const label = `Broker (${broker.broker})`;
    const health = await broker.getSessionHealth();
    return {
      name: label,
      status: health.connected && health.authenticated ? "UP" : "DEGRADED",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
      message: health.message ?? (health.connected ? "Connected" : "Not connected"),
    };
  } catch (err) {
    const broker = getBroker();
    const label = `Broker (${broker.broker})`;
    return {
      name: label,
      status: "DOWN",
      latencyMs: Date.now() - start,
      lastChecked: new Date().toISOString(),
      message: err instanceof Error ? err.message : "Connection failed",
    };
  }
}

/** Record a successful broker read. Unknown sources are ignored. */
export async function recordFreshness(source: string): Promise<void> {
  if (source !== "quotes" && source !== "positions" && source !== "orders") return;
  try {
    await markFreshness(source);
  } catch {
    // Non-fatal
  }
}

/** Freshness from the decision row. Quote staleness applies during the cash session. */
export async function getDataFreshness(): Promise<DataFreshnessEntry[]> {
  const now = new Date();
  try {
    const row = await getControls();
    const quoteAsOf = row.quotesAsOf?.getTime() ?? null;
    const positionsAsOf = row.positionsAsOf?.getTime() ?? null;
    const ordersAsOf = row.ordersAsOf?.getTime() ?? null;
    const reconAsOf = row.lastReconciliationAt?.getTime() ?? null;
    const reconMax = RECONCILIATION_MAX_AGE_MS / 1000;
    return [
      {
        source: "quotes",
        lastUpdated: row.quotesAsOf?.toISOString() ?? null,
        maxAgeSeconds: 15 * 60,
        isStale: isQuoteFeedStale(quoteAsOf, now),
      },
      {
        source: "positions",
        lastUpdated: row.positionsAsOf?.toISOString() ?? null,
        maxAgeSeconds: 120,
        isStale: positionsAsOf == null || now.getTime() - positionsAsOf > 120_000,
      },
      {
        source: "orders",
        lastUpdated: row.ordersAsOf?.toISOString() ?? null,
        maxAgeSeconds: 120,
        isStale: ordersAsOf == null || now.getTime() - ordersAsOf > 120_000,
      },
      {
        source: "reconciliation",
        lastUpdated: row.lastReconciliationAt?.toISOString() ?? null,
        maxAgeSeconds: reconMax,
        isStale:
          reconAsOf == null ||
          now.getTime() - reconAsOf > RECONCILIATION_MAX_AGE_MS ||
          row.lastReconciliationClean === false,
      },
    ];
  } catch {
    return [
      { source: "quotes", lastUpdated: null, maxAgeSeconds: 15 * 60, isStale: true },
      { source: "positions", lastUpdated: null, maxAgeSeconds: 120, isStale: true },
      { source: "orders", lastUpdated: null, maxAgeSeconds: 120, isStale: true },
      { source: "reconciliation", lastUpdated: null, maxAgeSeconds: 300, isStale: true },
    ];
  }
}

/** Record cron job execution on the job heartbeat table. */
export async function recordCronRun(
  name: string,
  result: "OK" | "ERROR",
  intervalSeconds: number
): Promise<void> {
  try {
    await saveHeartbeat({ name, result, intervalSeconds });
  } catch {
    // Non-fatal
  }
}

const HEARTBEAT_JOBS = [
  "reconciliation",
  "watchlist_eval",
  "proposal_expiry",
  "settlement",
  "time_stop_check",
  "auto_promote",
  "discover_eval",
  "risk_snapshot",
  "briefing_gen",
  "bot_auto_approve",
];

/** Status of the jobs the web process actually runs. */
export async function getCronStatuses(): Promise<CronJobStatus[]> {
  try {
    return await listHeartbeats(HEARTBEAT_JOBS);
  } catch {
    return HEARTBEAT_JOBS.map((name) => ({
      name,
      lastRun: null,
      nextRun: null,
      lastResult: "UNKNOWN" as const,
      intervalSeconds: 0,
    }));
  }
}
