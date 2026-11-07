---
name: be-reconcile
description: >
  Change broker reconciliation. Use for reconciliation.ts and the health
  reconciliation route. Startup, periodic, and end-of-day runs compare the
  database to the broker. The broker is the source of truth for fills.
---

# Reconciliation

`web/src/lib/services/reconciliation.ts`.

Exports: `runStartupReconciliation`, `runPeriodicReconciliation`, `runEodReconciliation`, `getLatestReconciliation`, `getReconciliationHistory`.

The file header lists the startup sequence: replay the WAL (`getOrphanedEntries`, `reconcileWalEntry`), fetch broker positions, compare to local positions, fetch broker orders, compare to local orders, verify protective stops, reconcile cash, record the run. Discrepancy types are `POSITION_MISMATCH`, `ORDER_MISMATCH`, `MISSING_STOP`, `CASH_MISMATCH`, `ORPHANED_WAL`. Severity is `CRITICAL`, `WARNING`, or `INFO`.

## Rules

1. A failed broker fetch is not an empty book. Do not delete local positions because the adapter threw.
2. Quantity comes from broker fills, not from the requested quantity.
3. A missing protective stop is CRITICAL. Do not auto-submit a new stop from reconciliation without the order path in `be-orders`.
4. Periodic runs are started by `be-jobs`. Do not also `setInterval` inside this file.
5. `GET /api/health/reconciliation` reads `getLatestReconciliation`. It does not start a run unless the handler already does. Read it before adding a POST.
6. After a CRITICAL mismatch, new exposure stays blocked until a later successful reconcile. Wire that through `be-risk` if you add the block. Do not only log it.
