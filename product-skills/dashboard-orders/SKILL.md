---
name: dashboard-orders
description: >
  Active and historical order tracking view with broker-confirmed state
  machines, bracket order trees, fill details, and order event timelines.
  Separates the order management view from the position view to provide
  operational clarity during order lifecycle events.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Orders, Fills, Execution, Trading, Swing-Trading]
    related_skills: [execute-entry, execute-exit, handle-order-error, reconcile-broker, dashboard-positions]
---

# Dashboard — Orders

**All order states on this page are broker-authoritative. The system
shows broker-confirmed states only, never optimistic predictions.
The only exception is PENDING_NEW before broker acknowledgment, which
shows with a "submitting..." indicator.**

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Orders       Active: 4   Today: 8    [Filters ▾] │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── ACTIVE ORDERS ────────────────────────────────────┐    │
│  │                                                      │    │
│  │  📦 AAPL BUY 85 — Bracket (FILLED → watching legs)   │    │
│  │  ├ Entry:       BUY 85 @ MKT    → FILLED $196.20    │    │
│  │  ├ Stop-Loss:   SELL 85 @ STOP $190.00  → HELD       │    │
│  │  └ Take-Profit: SELL 85 @ LMT $208.40  → HELD       │    │
│  │                                                      │    │
│  │  📦 NVDA BUY 120 — Bracket (FILLED → watching legs)   │    │
│  │  ├ Entry:       BUY 120 @ MKT   → FILLED $141.50    │    │
│  │  ├ Stop-Loss:   SELL 120 @ STOP $135.00 → HELD       │    │
│  │  └ Take-Profit: SELL 120 @ LMT $152.00 → HELD       │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── TODAY'S COMPLETED ────────────────────────────────┐    │
│  │  MSFT SELL 50 @ MKT — FILLED $412.30 (time stop)    │    │
│  │  META BUY 70 — REJECTED (insufficient buying power)  │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ORDER DETAIL (click any order)                             │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  ...                                                  │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Active Orders Section

### Bracket Order Tree

Each bracket order is a tree with parent and child legs:
- **Parent (entry)**: BUY/SELL with status
- **Stop-loss child**: OCO with take-profit, status
- **Take-profit child**: OCO with stop-loss, status

States:

| State | Display | Color |
|-------|---------|-------|
| PENDING_NEW | "Submitting..." | Gray, spinner |
| ACCEPTED | "Accepted" | Blue |
| HELD | "Active" | Green |
| PARTIALLY_FILLED | "Partial X/Y" | Yellow |
| FILLED | "Filled @ $X" | Green |
| CANCELLED | "Cancelled" | Gray |
| REJECTED | "Rejected: reason" | Red |
| EXPIRED | "Expired" | Gray |
| PENDING_CANCEL | "Cancelling..." | Yellow, spinner |

### Real-time updates
- WebSocket events update order states immediately upon broker confirmation
- Flash animation on state change (brief highlight)
- Sound alert on fills (configurable)

## Order Detail View

When an order is clicked, show:

```
┌─────────────────────────────────────────────────────────────┐
│  ORDER DETAIL                                               │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── IDENTIFICATION ────────────────────────────────────┐   │
│  │ Client Order ID:  ar-2026-10-31-aapl-buy-abc123      │   │
│  │ Broker Order ID:  ibkr-xyz-789-def                    │   │
│  │ Proposal ID:      prop-2026-10-31-aapl-buy-abc123    │   │
│  │ Approval Hash:    7f3a2b1c... (verified ✅)           │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── ORDER PARAMETERS ─────────────────────────────────┐   │
│  │ Symbol:    AAPL           Side:      BUY             │   │
│  │ Qty:       85             Type:      Market          │   │
│  │ TIF:       Day            Account:   PAPER-xxxx      │   │
│  │ Mode:      PAPER                                     │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── FILL DETAILS ─────────────────────────────────────┐   │
│  │ Filled qty:     85 / 85                              │   │
│  │ Avg fill price: $196.20                              │   │
│  │ Fill time:      2026-10-31 09:45:12.342 ET           │   │
│  │                                                       │   │
│  │ Fill breakdown:                                       │   │
│  │  Fill 1: 85 @ $196.20 at 09:45:12.342                │   │
│  │                                                       │   │
│  │ Slippage: $0.00 (market order at open)                │   │
│  │ Commission: $0.43 (IBKR $0.005/share × 85)            │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── EVENT TIMELINE ───────────────────────────────────┐   │
│  │ 09:44:58  Proposal created                           │   │
│  │ 09:44:59  Risk gate: ALLOW                           │   │
│  │ 09:45:01  Approved (hash: 7f3a...)                   │   │
│  │ 09:45:02  Submitted to broker                        │   │
│  │ 09:45:02  Broker accepted                            │   │
│  │ 09:45:12  Filled 85 @ $196.20                        │   │
│  │ 09:45:13  Stop-loss submitted                        │   │
│  │ 09:45:13  Stop-loss accepted (HELD)                  │   │
│  │ 09:45:13  Take-profit submitted                      │   │
│  │ 09:45:14  Take-profit accepted (HELD)                │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Order State Machine Visualization

Interactive visualization of the order state machine for the
selected order:

```
                         ┌──────────┐
                    ┌───→│ REJECTED │
                    │    └──────────┘
┌─────────────┐    │    ┌──────────┐       ┌────────┐
│ PENDING_NEW │───→├───→│ ACCEPTED │──────→│ FILLED │
└─────────────┘    │    └──────────┘       └────────┘
                    │         │                 ▲
                    │         ▼                 │
                    │    ┌──────────────┐       │
                    │    │PARTIALLY_FILL│───────┘
                    │    └──────────────┘
                    │         │
                    │         ▼
                    │    ┌──────────┐
                    └───→│CANCELLED │
                         └──────────┘
```

Current state highlighted. Completed transitions shown with green
path. Available transitions shown with dotted lines.

## Error Orders Section

Orders in error states get special treatment:

### Rejected Orders
- Show rejection reason from broker
- Show what action was taken (or "pending action")
- Link to `handle-order-error` skill procedures

### Timed-out / Unknown State
- Show amber warning: "State uncertain — reconciliation needed"
- Show last known state and timestamp
- "Reconcile Now" button → triggers `reconcile-broker`

### Partial Fills
- Show filled vs remaining quantity
- Show current broker state (is remaining still active?)
- If bracket: show adjusted stop/target for partial quantity

## Filters and Search

- **Status filter**: Active / Filled / Cancelled / Rejected / All
- **Date range**: Today / Last 7 days / Last 30 days / Custom
- **Symbol search**: Type-ahead symbol filter
- **Side filter**: BUY / SELL / All
- **Type filter**: Market / Limit / Stop / Bracket / All
- **Sort**: By time (newest first), by symbol, by status

## Verification

- All displayed order states match broker-confirmed states
- Fill prices match broker trade confirmations
- Bracket order children are correctly linked to parent
- Event timeline is chronologically accurate
- Partial fills show correct remaining quantities
- Rejected orders show broker's actual rejection reason
- client_order_id is unique and matches the idempotency key
- Slippage calculation is correct (fill price vs intended price)
- No order is shown as "filled" without broker confirmation
