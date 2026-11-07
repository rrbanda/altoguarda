---
name: be-jobs
description: >
  Change in-process background jobs. Use for background-jobs.ts and
  instrumentation.ts. Jobs are reconciliation, watchlist evaluation, proposal
  expiry, and settlement. They run inside the Next.js Node process.
---

# Background jobs

`web/src/instrumentation.ts` calls `initBackgroundJobs` only when `NEXT_RUNTIME === "nodejs"`. `initBackgroundJobs` in `web/src/lib/services/background-jobs.ts` is idempotent (`initialized` flag).

Intervals, in seconds, from env or the default:

| Env | Default | Work |
|-----|---------|------|
| `BG_RECONCILIATION_INTERVAL_S` | 60 | `runPeriodicReconciliation`, then `recordCronRun("reconciliation")` and `recordFreshness` |
| `BG_WATCHLIST_INTERVAL_S` | 30 | `evaluateWatchlistAlerts` |
| `BG_PROPOSAL_EXPIRY_INTERVAL_S` | 60 | `expireStaleProposals` |
| `BG_SETTLEMENT_INTERVAL_S` | 120 | `runSettlementScan` |

`envMs` treats the env value as seconds and multiplies by 1000. A bad number falls back to the default. Errors are logged and recorded as cron `ERROR`. They must not clear the interval.

## Rules

1. `initBackgroundJobs` is already called from `instrumentation.ts` and from `GET /api/health`. The `initialized` flag makes the second call a no-op. Do not add a third caller. `stopBackgroundJobs` clears the intervals. Do not add another lock unless the issue is double runs.
2. A job calls the domain service (`be-reconcile`, `be-alerts`, `be-proposals`, `be-settlement`). It does not inline broker HTTP.
3. Record cron health through `health-service.ts` so `/health` can show the run. Do not invent a new status string. Existing codes used here are `OK` and `ERROR`.
4. Do not submit orders from the watchlist or settlement timers.
