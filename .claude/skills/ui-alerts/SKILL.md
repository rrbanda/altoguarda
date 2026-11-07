---
name: ui-alerts
description: >
  Change the alerts inbox at /alerts. Use for severity filters, acknowledge,
  and unread grouping. Requirement AR-F13. Acknowledging an alert does not
  approve a trade.
---

# Alerts UI

Route `/alerts`. Page `web/src/app/(dashboard)/alerts/page.tsx`. Data is `useAlerts`. The sidebar badge uses `useUnreadAlertCount` from the same hook file. Requirement AR-F13.

## Procedure

1. Filter chips use `severityConfig`. The active filter keeps alerts of that severity. The all filter shows every alert returned.
2. Split the filtered list into unread and read using `acknowledged`. Unread count is the filtered unread length, not the global badge, when a severity filter is on.
3. Acknowledge is `POST /api/alerts/:id/acknowledge`, then refresh the hook. One click acknowledges that alert. Do not acknowledge the whole list unless a control for that already exists.
4. Each row uses the severity icon and colors from `severityConfig`. A link on the row goes where the alert's action href already points. Do not send every alert to `/proposals`.
5. Loading is `AlertRowSkeleton`. Error and empty use `EmptyState`. Empty means no alerts in the current filter, not that risk is clear.
6. Do not use this page to dismiss a circuit breaker or a missing stop. Those stay visible until the underlying state changes. Acknowledgement is read state only.

## Files

`alerts/page.tsx`, `use-alerts.ts`, `Alert` and `AlertSeverity` in `@/types/trading`.
