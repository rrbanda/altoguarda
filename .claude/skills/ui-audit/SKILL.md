---
name: ui-audit
description: >
  Change the audit trail page at /audit. Use for the event filter, paging,
  payload expand, and Verify Chain. Requirement AR-F01. The page is read-only.
  It never rewrites the hash chain.
---

# Audit UI

Route `/audit`. Page `web/src/app/(dashboard)/audit/page.tsx`. It calls `useSWR` with `fetcher` directly, not a dedicated hook. Requirement AR-F01. What gets logged is the `audit-trail` trading skill. This skill is the screen.

## Procedure

1. The list request is `GET /api/audit?type&limit=50&offset`. Changing the filter resets offset to 0. Refresh interval is 30 seconds. Page size is the `PAGE_SIZE` constant, 50.
2. Filter values are the `EVENT_TYPES` array in the page: empty for all, then `order.submitted`, `order.filled`, `order.cancelled`, `order.rejected`, `proposal.created`, `proposal.approved`, `proposal.rejected`, `stop.trailed`, `reconciliation.run`, `reconciliation.critical`, `config.changed`, `kill_switch.activated`, `mode.changed`. Add a filter only when the API already emits that type.
3. A row shows time, event type, source, and a shortened hash from `truncateHash`. Expand shows payload keys that do not start with `_` and are not `prevHash`, at most 12, then a remainder count. Objects render as JSON text. If a payload contains a secret or a full account id, redact the value in the renderer. Do not drop the row.
4. `mode.changed` is a record. The row must not include a control that sets `TRADING_MODE`.
5. Verify Chain calls `GET /api/audit?verify=true`. Show `valid` and `checked`. Show `brokenAt` when present. A failed fetch is not a valid chain. There is no Repair button.
6. Loading uses `Skeleton`. Empty means no events for the filter. Color for rejected, critical, and kill-switch rows is danger. Approved and filled rows use a success tint. Those tints are not buttons.

## Files

`audit/page.tsx`, `web/src/lib/api/fetcher.ts`, `web/src/app/api/audit/route.ts` for the query contract only. Do not change hash logic from a UI task.
