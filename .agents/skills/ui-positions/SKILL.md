---
name: ui-positions
description: >
  Change the open-positions cards at /positions. Use for P&L, the stop-to-target
  bar, stop method, and the empty state. Requirement AR-F11. Levels on the card
  come from the position record, not from a guessed percent.
---

# Positions UI

Route `/positions`. The screen is `web/src/app/(dashboard)/positions/page.tsx`. Data is `usePositions`. Requirement AR-F11.

## Procedure

1. Each open position is a `PositionCard`. Entry, last price, stop, and target come from the mapped position. The stop-to-target bar is `PriceProgressBar`: current and entry are clamped between stop and target. If stop and target are equal, do not divide by zero. Keep the existing guard.
2. P&L uses profit and loss colors. The stop label is not a promise of fill price. Do not add copy that says the stop caps the loss.
3. `StopIcon` switches on `StopMethod`. A time stop line renders only when `timeStopDays` is present.
4. Setup badges use `setupBadgeColor`. Do not invent a setup type when the record has none. Show the value the mapper produced.
5. Empty state points at approving a proposal. Loading uses `CardSkeleton`. An error is not an empty book.
6. Do not add a market-close button on this card unless the issue is an execution change with AR-F11 acceptance. Discretionary exit is a new proposal, not a silent flatten.

## Files

`positions/page.tsx`, `use-positions.ts`. The overview page has a separate, lossier position mapper. Changing it is `ui-overview`, not this skill.
