/**
 * Background Jobs — periodic tasks that run in the Next.js process
 *
 * Registered on first API request (via instrumentation or lazy init).
 * - Reconciliation: every 60s during market hours
 * - Watchlist evaluation: every 30s
 * - Proposal/approval expiry: every 60s
 * - Data freshness tracking: on each cycle
 */

import { runPeriodicReconciliation } from "./reconciliation";
import { evaluateWatchlistAlerts } from "./watchlist-service";
import { expireStaleProposals } from "./proposal-service";
import { recordCronRun, recordFreshness } from "./health-service";
import { runSettlementScan } from "./settlement-service";

let initialized = false;
const intervals: NodeJS.Timeout[] = [];

function envMs(key: string, fallbackSeconds: number): number {
  const v = process.env[key];
  if (!v) return fallbackSeconds * 1000;
  const n = parseInt(v, 10);
  return isNaN(n) ? fallbackSeconds * 1000 : n * 1000;
}

/** Initialize background jobs (idempotent) */
export function initBackgroundJobs(): void {
  if (initialized) return;
  initialized = true;

  const reconIntervalMs = envMs("BG_RECONCILIATION_INTERVAL_S", 60);
  const watchlistIntervalMs = envMs("BG_WATCHLIST_INTERVAL_S", 30);
  const expiryIntervalMs = envMs("BG_PROPOSAL_EXPIRY_INTERVAL_S", 60);
  const settlementIntervalMs = envMs("BG_SETTLEMENT_INTERVAL_S", 120);

  console.log(
    `[background] Starting jobs (recon=${reconIntervalMs / 1000}s, watchlist=${watchlistIntervalMs / 1000}s, expiry=${expiryIntervalMs / 1000}s, settlement=${settlementIntervalMs / 1000}s)`
  );

  // Reconciliation
  intervals.push(
    setInterval(async () => {
      try {
        await runPeriodicReconciliation();
        await recordCronRun("reconciliation", "OK", reconIntervalMs / 1000);
        await recordFreshness("reconciliation");
      } catch (err) {
        console.error("[background] Reconciliation error:", err);
        await recordCronRun("reconciliation", "ERROR", reconIntervalMs / 1000);
      }
    }, reconIntervalMs)
  );

  // Watchlist evaluation
  intervals.push(
    setInterval(async () => {
      try {
        await evaluateWatchlistAlerts();
        await recordCronRun("watchlist_eval", "OK", watchlistIntervalMs / 1000);
        await recordFreshness("watchlist");
      } catch (err) {
        console.error("[background] Watchlist eval error:", err);
        await recordCronRun(
          "watchlist_eval",
          "ERROR",
          watchlistIntervalMs / 1000
        );
      }
    }, watchlistIntervalMs)
  );

  // Proposal/approval expiry
  intervals.push(
    setInterval(async () => {
      try {
        const expired = await expireStaleProposals();
        if (expired > 0) {
          console.log(`[background] Expired ${expired} proposals`);
        }
        await recordCronRun("proposal_expiry", "OK", expiryIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Proposal expiry error:", err);
        await recordCronRun(
          "proposal_expiry",
          "ERROR",
          expiryIntervalMs / 1000
        );
      }
    }, expiryIntervalMs)
  );

  // Settlement scan — find closed positions, create PENDING reflections, trigger agent
  intervals.push(
    setInterval(async () => {
      try {
        const result = await runSettlementScan();
        if (result.reflectionsCreated > 0) {
          console.log(
            `[background] Settlement: created ${result.reflectionsCreated} reflections, triggered ${result.agentTriggered} agent calls`
          );
        }
        await recordCronRun("settlement", "OK", settlementIntervalMs / 1000);
      } catch (err) {
        console.error("[background] Settlement scan error:", err);
        await recordCronRun("settlement", "ERROR", settlementIntervalMs / 1000);
      }
    }, settlementIntervalMs)
  );

  console.log("[background] Background jobs started");
}

/** Stop all background jobs (for graceful shutdown) */
export function stopBackgroundJobs(): void {
  for (const interval of intervals) {
    clearInterval(interval);
  }
  intervals.length = 0;
  initialized = false;
  console.log("[background] Background jobs stopped");
}
