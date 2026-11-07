---
name: ui-health
description: >
  Change the system health page at /health. Use for service cards, cron rows,
  and the overall status. Requirement AR-F01. Degraded health is a reason to
  avoid new exposure. The page does not clear a trading gate.
---

# Health UI

Route `/health`. Page `web/src/app/(dashboard)/health/page.tsx`. Data is `useHealthServices`. The header dot uses the smaller `useHealth` hook in the dashboard layout. Requirement AR-F01.

## Procedure

1. Map API status with `mapServiceStatus`: `UP` to `HEALTHY`, `DOWN` to `DOWN`, `DEGRADED` to `DEGRADED`. Cron results use `mapCronResult`: success, failure, running, or never run. Intervals use `formatInterval`.
2. Overall copy is healthy only when every mapped service is `HEALTHY`. One down or degraded service means the page is not all-clear.
3. Each card shows name, badge from `healthBadge`, icon from `serviceIcons` or a server fallback, response time in milliseconds when present, and `TimeAgo` for `lastCheck`. An empty service list says "No services configured." It is not an error.
4. Loading is `HealthLoadingSkeleton`. Request failure is `EmptyState`, not an empty healthy board.
5. Do not add a button that opens the trading gate, restarts a broker, or hides a down service. Reconciliation detail stays on the data this hook returns. The hash-chain log is `/audit` (`ui-audit`).

## Files

`health/page.tsx`, `use-health.ts`. Header `HealthDot` is `web-ui-shell`.
