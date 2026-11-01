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

let initialized = false;
const intervals: NodeJS.Timeout[] = [];

/** Initialize background jobs (idempotent) */
export function initBackgroundJobs(): void {
  if (initialized) return;
  initialized = true;

  console.log("[background] Starting background jobs...");

  // Reconciliation — every 60 seconds
  intervals.push(
    setInterval(async () => {
      try {
        await runPeriodicReconciliation();
        await recordCronRun("reconciliation", "OK", 60);
        await recordFreshness("reconciliation");
      } catch (err) {
        console.error("[background] Reconciliation error:", err);
        await recordCronRun("reconciliation", "ERROR", 60);
      }
    }, 60_000)
  );

  // Watchlist evaluation — every 30 seconds
  intervals.push(
    setInterval(async () => {
      try {
        await evaluateWatchlistAlerts();
        await recordCronRun("watchlist_eval", "OK", 30);
        await recordFreshness("watchlist");
      } catch (err) {
        console.error("[background] Watchlist eval error:", err);
        await recordCronRun("watchlist_eval", "ERROR", 30);
      }
    }, 30_000)
  );

  // Proposal/approval expiry — every 60 seconds
  intervals.push(
    setInterval(async () => {
      try {
        const expired = await expireStaleProposals();
        if (expired > 0) {
          console.log(`[background] Expired ${expired} proposals`);
        }
        await recordCronRun("proposal_expiry", "OK", 60);
      } catch (err) {
        console.error("[background] Proposal expiry error:", err);
        await recordCronRun("proposal_expiry", "ERROR", 60);
      }
    }, 60_000)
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
