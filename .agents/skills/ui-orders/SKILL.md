---
name: ui-orders
description: >
  Change the orders table at /orders. Use for active, filled, and cancelled
  tabs and for bracket grouping. Requirements AR-F09, AR-F10, and AR-F11.
  The table displays broker-backed order state. It does not submit orders.
---

# Orders UI

Route `/orders`. The screen is `web/src/app/(dashboard)/orders/page.tsx`. Data is `useOrders`. Requirements AR-F09, AR-F10, and AR-F11.

## Procedure

1. Tabs filter in `filterOrders`. Active is `PENDING_NEW`, `SUBMITTED`, `ACKNOWLEDGED`, `PARTIALLY_FILLED`. Filled is `FILLED`. Cancelled is `CANCELLED`, `REJECTED`, `EXPIRED`, and `FAILED`. Any other tab value shows every order.
2. `groupOrdersByBracket` keeps entry, stop, and target together. Child rows use `isChild` and a muted background. `bracketLabel` names the role. Do not split a bracket across tabs by hiding its children when the parent matches.
3. Status text replaces the first underscore with a space and uses `statusBadgeColor`. Prices go through `displayPrice`. Format money with `formatCurrency`.
4. Map API rows with `mapDbOrder`. Unknown status becomes the string `UNKNOWN`. Show that badge. Do not coerce it to filled.
5. Empty copy says bracket orders appear after a proposal is approved, with status from the broker. Keep that meaning if you edit the sentence. Loading uses `TableRowSkeleton`.
6. This page does not submit, cancel, or replace an order unless a control already on the page does that. Adding a cancel control is an execution change, not a styling change. Stop and ask for the requirement id.

## Files

`orders/page.tsx`, `use-orders.ts`, order types in `@/types/trading`.
