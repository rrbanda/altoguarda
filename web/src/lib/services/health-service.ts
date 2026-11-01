/**
 * Health Service — aggregates service status, data freshness, cron job state
 */

import { db } from "@/lib/db";
import { redis } from "@/lib/redis";
import { getBroker } from "@/lib/broker";
import { sql } from "drizzle-orm";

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

const FRESHNESS_PREFIX = "freshness:";
const CRON_PREFIX = "cron:";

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

/** Record data freshness update */
export async function recordFreshness(source: string): Promise<void> {
  try {
    await redis.set(
      `${FRESHNESS_PREFIX}${source}`,
      new Date().toISOString()
    );
  } catch {
    // Non-fatal
  }
}

/** Get data freshness for all tracked sources */
export async function getDataFreshness(): Promise<DataFreshnessEntry[]> {
  const sources: { name: string; maxAge: number }[] = [
    { name: "quotes", maxAge: 30 },
    { name: "positions", maxAge: 60 },
    { name: "orders", maxAge: 30 },
    { name: "reconciliation", maxAge: 120 },
    { name: "watchlist", maxAge: 60 },
  ];

  const entries: DataFreshnessEntry[] = [];

  for (const source of sources) {
    try {
      const lastUpdated = await redis.get(
        `${FRESHNESS_PREFIX}${source.name}`
      );
      const isStale = lastUpdated
        ? (Date.now() - new Date(lastUpdated).getTime()) / 1000 > source.maxAge
        : true;

      entries.push({
        source: source.name,
        lastUpdated,
        maxAgeSeconds: source.maxAge,
        isStale,
      });
    } catch {
      entries.push({
        source: source.name,
        lastUpdated: null,
        maxAgeSeconds: source.maxAge,
        isStale: true,
      });
    }
  }

  return entries;
}

/** Record cron job execution */
export async function recordCronRun(
  name: string,
  result: "OK" | "ERROR",
  intervalSeconds: number
): Promise<void> {
  try {
    const now = new Date();
    const data = JSON.stringify({
      lastRun: now.toISOString(),
      nextRun: new Date(
        now.getTime() + intervalSeconds * 1000
      ).toISOString(),
      lastResult: result,
      intervalSeconds,
    });
    await redis.set(`${CRON_PREFIX}${name}`, data);
  } catch {
    // Non-fatal
  }
}

/** Get cron job statuses */
export async function getCronStatuses(): Promise<CronJobStatus[]> {
  const jobs = [
    "reconciliation",
    "watchlist_eval",
    "quote_refresh",
    "proposal_expiry",
  ];

  const statuses: CronJobStatus[] = [];

  for (const job of jobs) {
    try {
      const raw = await redis.get(`${CRON_PREFIX}${job}`);
      if (raw) {
        const data = JSON.parse(raw);
        statuses.push({ name: job, ...data });
      } else {
        statuses.push({
          name: job,
          lastRun: null,
          nextRun: null,
          lastResult: "UNKNOWN",
          intervalSeconds: 0,
        });
      }
    } catch {
      statuses.push({
        name: job,
        lastRun: null,
        nextRun: null,
        lastResult: "UNKNOWN",
        intervalSeconds: 0,
      });
    }
  }

  return statuses;
}
