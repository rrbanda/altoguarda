---
name: be-health
description: >
  Change health checks. Use for health-service and the /api/health routes.
  PostgreSQL, Redis, and the broker are probed. GET /api/health and
  GET /api/health/broker do not require auth and the first also starts jobs.
---

# Health

`web/src/lib/services/health-service.ts`.

`checkAllServices` probes PostgreSQL (`SELECT 1`), Redis (`PING`), and `broker.getSessionHealth()` through `getBroker()`. Postgres and Redis are `UP` or `DOWN`. The broker is `UP` only when `connected` and `authenticated` are both true, `DEGRADED` when the call returns otherwise, and `DOWN` when it throws. `getOverallStatus` returns `DOWN` if any service is down, otherwise `DEGRADED` if any is degraded, otherwise `UP`.

`GET /api/health` has no auth. It calls `initBackgroundJobs` (`be-jobs`) and then `checkAllServices`. A thrown check returns `status: "DOWN"` and an empty services array.

`GET /api/health/broker` has no auth. The file says the header HealthDot loads before login. It returns `broker.getSessionHealth()` plus the broker name. A failure still returns JSON the dot can render. Do not put account numbers or keys in that payload.

`GET /api/health/services` requires auth and adds freshness and cron rows. Freshness keys are `freshness:{source}` from `recordFreshness`. Cron keys are `cron:{name}` from `recordCronRun` with result `OK`, `ERROR`, or `UNKNOWN`.

`GET /api/health/reconciliation` requires auth and reads the latest reconciliation (`be-reconcile`). It is not a button that opens the trading gate.

Do not add a fourth probe that can mark the process healthy when Postgres or Redis is down. Do not start orders from a health route.
