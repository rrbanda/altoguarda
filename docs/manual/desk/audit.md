# Audit Trail

Status: **As built.** Route: `/audit`. Requirement: AR-F01.

The audit trail is the append-only history of material events. Rows are hash-chained. You can filter by event type, page through them, and expand a payload.

## What you see

Verify Chain calls `GET /api/audit?verify=true` and reports whether the chain matches. An empty log means no events have been written yet.

## What it will not do

There is no edit and no delete. Verifying the chain does not repair it. A broken chain is an incident, not a button that rewrites history.
