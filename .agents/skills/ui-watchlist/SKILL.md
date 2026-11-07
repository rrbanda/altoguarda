---
name: ui-watchlist
description: >
  Change the curated buy-point watchlist at /watchlist. Use for status badges,
  distance to the buy point, and the empty table. Requirement AR-F13. This is
  not the Discover board.
---

# Watchlist UI

Route `/watchlist`. The whole screen is `web/src/app/(dashboard)/watchlist/page.tsx`. Data is `useWatchlist`. Requirement AR-F13.

## Procedure

1. This table is trader-curated buy-point alerts. Discover's Qualified column is a different list. Do not merge the two components.
2. Map rows with `mapDbWatchlistItem`. Status badges are exactly `MONITORING`, `APPROACHING`, `IN_ZONE` (label IN ZONE, profit tint, `animate-pulse`), `TRIGGERED` (accent), `EXPIRED` (loss), `REMOVED` (muted, line-through). Unknown statuses use the muted badge and the raw text.
3. Distance uses `distanceColor`. An `IN_ZONE` row may use `bg-profit/[0.04]`. Profit color here means price is in the entry zone, not that a trade was submitted.
4. Empty and error both use `EmptyState`. Do not render an empty table when the hook errors.
5. There is no approve control and no Deep Analyze on this page. A link to Discover or Analysis is allowed only as navigation, and it must not auto-submit an order.

## Files

`watchlist/page.tsx`, `use-watchlist.ts`, `WatchlistItemStatus` in `@/types/trading`.
