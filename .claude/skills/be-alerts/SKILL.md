---
name: be-alerts
description: >
  Change alert creation, dedup, acknowledge, and watchlist evaluation.
  Use for alert-service, watchlist-service, and their API routes.
  Requirement AR-F13. Evaluation does not place orders.
---

# Alerts and watchlist

`web/src/lib/services/alert-service.ts` and `watchlist-service.ts`. Routes: `web/src/app/api/alerts/route.ts`, `alerts/[id]/acknowledge/route.ts`, `watchlist/route.ts`, `watchlist/[id]/route.ts`. Discover price alerts are `discover/alerts/poll` and `discover-alerts.ts`. That poll is the Discover pipeline, not this watchlist table (`be-discover`).

## Procedure

1. Create alerts through `createAlert`. The dedup key is `alert:dedup:{category}:{title}:{symbol}` for 300 seconds. A hit returns `{ id: 0, deduplicated: true }` and skips the insert. If Redis throws, the insert still happens. Severities are `CRITICAL`, `WARNING`, and `INFO`. Categories are `TRADE`, `RISK`, `DATA`, `SYSTEM`, `WATCHLIST`, and `DISCOVER`.
2. Acknowledge is `POST /api/alerts/:id/acknowledge`. It marks the row read. It does not close a position or approve a proposal.
3. `evaluateWatchlistAlerts` runs on the watchlist interval from `be-jobs`. Distance to `alertPrice` or else `buyPoint` sets `TRIGGERED` at or through the price, `IN_ZONE` within 2%, `APPROACHING` within 5%, and `MONITORING` beyond that. It alerts on the transition into `TRIGGERED` or into `IN_ZONE`. `EXPIRED` and `REMOVED` exist on the table. This function does not assign them. It does not call `submitBracketWithWal`. A missing quote skips that symbol.
4. Watchlist CRUD is the watchlist route. Discover candidate stages are a different table. Do not write a Discover id into the watchlist table to "sync" them.
5. Adding a severity or category means updating this union and the alerts page (`ui-alerts`) in the same change. `registerAlertEventListeners` creates alerts from in-process events. Read it before adding another listener that would double-insert.
