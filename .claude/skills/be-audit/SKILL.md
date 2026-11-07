---
name: be-audit
description: >
  Change the audit log writer and reader. Use for audit-service and
  /api/audit. Events are append-only and hash-chained. Verify reads the
  chain. It does not repair it.
---

# Audit

`web/src/lib/services/audit-service.ts`. `GET /api/audit` lists events. `GET /api/audit?verify=true` calls `verifyHashChain(500)`.

Write rows only through `recordAuditEvent`. It loads the latest `eventHash`, uses `genesis` when the table is empty, and stores `prevHash` plus a SHA-256 `eventHash` of `prevHash`, event type, payload, source, and a new timestamp. Do not insert into `audit_events` from a route. `emitEvent` is a different bus (`be-events`). It does not write this table.

## Rules

1. Append only. No update or delete API. A UI task must not add one (`ui-audit`).
2. `verifyHashChain` defaults to 100 rows. `GET /api/audit?verify=true` passes 500. A broken link returns `{ valid: false, checked, brokenAt }` with HTTP 200. HTTP 500 is only the catch path when the query throws. Return that JSON. Do not rewrite `valid` to true.
3. List filters use the `type` query param. Pagination is `limit` (capped at 500, default 100) and `offset`. The page asks for 50.
4. Payload must not contain API keys, passphrase hashes, or raw broker secrets. Account ids that must be stored are masked the same way settings masks them, or omitted.
5. `mode.changed` may be an event type the UI filters. Recording it does not change `TRADING_MODE`.
