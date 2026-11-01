# UX / interaction specification — DRAFT

## Primary navigation
Overview, Discover, Watchlist, Trade proposals, Approval inbox, Orders & positions, Performance, Journal, Risk settings (read-only unless owner approved), Data/connection health, Demo & replay.

## Safety-critical interface rules
- Persistent, visually distinct `PAPER` or `LIVE` label on every order/position/approval screen; show real broker account alias (never full sensitive ID).
- Proposed trade is not an executed trade; show timestamped quote, strategy/version, plan, estimated costs, risk and data quality.
- Approval form includes immutable exact order fields and what protective exits are authorized. Editing fields creates new proposal and invalidates approval.
- Display ordered states (`pending`, `partially filled`, `filled`, `cancelled`, `rejected`, `unknown`) with broker source and last reconciled time.
- Clear emergency pause; no fake button or optimistic success toast for unconfirmed submission.
- Alert without overloading users; no misleading green profit badges on hypothetical estimates.

## Core pages acceptance
Opportunity list explains ranking and stale/no-trade states; order detail links proposal->approval->risk evaluation->broker confirmation; performance cleanly separates paper/live/replay and realized/unrealized.
