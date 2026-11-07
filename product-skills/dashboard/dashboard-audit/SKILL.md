---
name: dashboard-audit
description: >
  Read-only audit trail page at /audit. Browse the hash-chained event log and
  verify chain integrity. Use when building or changing the audit screen.
  The page never edits events, repairs hashes, or submits orders.
version: 1.0.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Audit, Compliance, Swing-Trading]
    related_skills: [audit-trail, reconcile-broker, dashboard-health, dashboard-orders]
---

# Dashboard — Audit Trail

**The forensic record, not a trading control.** Traders and operators use this page to see what the system already recorded. What to log, retention, and exports belong to the agent skill `audit-trail`. This skill is only `/audit`.

Feature spec: [feature-intelligence.md](../../../docs/00-product/feature-intelligence.md) audit section. The page and `GET /api/audit` are the implemented contract.

## Rules

- Events are append-only. The page has no create, edit, or delete action.
- A failed or broken chain is shown as broken. There is no Repair control and no rewrite of `prevHash` or `eventHash`.
- Verification reads the chain. It does not place, cancel, or approve orders.
- An event type `mode.changed` is a historical record. It does not switch `TRADING_MODE`.
- Do not render raw secrets, full account numbers, or broker tokens if they appear inside a payload. Show the field name and a redaction, and keep the hash.

## Layout

```
Audit Trail
Immutable hash-chained log of trading system events
[Verify Chain]

Filter: event type          Page size 50 · newer page / older page

time · event type · source · truncated event hash
  expanded payload (non-underscore fields, first 12 keys)
```

Empty result is an empty log, not a synthetic "all clear" trade decision. Load failure is an error with retry, not an empty success.

## Data

`GET /api/audit?type=&limit=50&offset=`

The client refreshes about every 30 seconds. Changing the filter resets offset to 0. `limit` on the server is capped at 500. This page asks for 50.

Implemented filter values:

| Value | Label |
|-------|--------|
| (empty) | All Events |
| `order.submitted` | Order Submitted |
| `order.filled` | Order Filled |
| `order.cancelled` | Order Cancelled |
| `order.rejected` | Order Rejected |
| `proposal.created` | Proposal Created |
| `proposal.approved` | Proposal Approved |
| `proposal.rejected` | Proposal Rejected |
| `stop.trailed` | Stop Trailed |
| `reconciliation.run` | Reconciliation |
| `reconciliation.critical` | Reconciliation Critical |
| `config.changed` | Config Changed |
| `kill_switch.activated` | Kill Switch |
| `mode.changed` | Mode Changed |

Each row shows `timestamp`, `eventType`, `source`, and a shortened `eventHash`. Expanding a row shows payload entries whose keys do not start with `_` and are not `prevHash`. Show at most 12 fields, then a count of the rest. Nested objects are shown as JSON text, not executed.

Color is informational: rejected, critical, and kill-switch events read as danger; approved and filled events read as success; cancelled and expired events read as warning. Color is not an approval button.

## Verify

`GET /api/audit?verify=true` checks up to 500 events via `verifyHashChain`.

| Result | Show |
|--------|------|
| `{ valid: true, checked }` | Chain intact, with the checked count |
| `{ valid: false, checked, brokenAt }` | Chain broken, including `brokenAt` when present |
| Request failure | Not verified. Do not report the chain as intact |

Treat a broken chain as a reason to distrust the log until an operator investigates. Do not continue into a new live entry from this page.

## Out of scope for this page

Form 8949 export, retention edits, and hash-chain repair stay out of the UI. Health (`/health`) remains the service and freshness view. Orders and proposals remain their own pages. This page links the evidence. It does not replace them.
