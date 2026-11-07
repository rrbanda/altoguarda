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

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Orders · active count · today's count"]
  Active["Active orders"]
  Done["Today's completed"]
  Head ==> Active ==> Done
  class Head you
  class Active ask
  class Done go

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

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Order detail"]
  Id["Identification"]
  Params["Order parameters"]
  Fill["Fill details"]
  Time["Event timeline"]
  Head ==> Id ==> Params ==> Fill ==> Time
  class Head,Id you
  class Params web
  class Fill go
  class Time db

```

## Order State Machine Visualization

Interactive visualization of the order state machine for the
selected order:

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  Pending["PENDING_NEW"]
  Accepted["ACCEPTED"]
  Partial["PARTIALLY_FILLED"]
  Filled["FILLED"]
  Rejected["REJECTED"]
  Cancelled["CANCELLED"]

  Pending ==> Accepted
  Pending -.-> Rejected
  Pending -.-> Cancelled
  Accepted ==> Partial
  Accepted ==> Filled
  Accepted -.-> Cancelled
  Partial ==> Filled
  Partial -.-> Cancelled


  class Pending web
  class Accepted,Partial ask
  class Filled go
  class Rejected,Cancelled stop

  linkStyle 0,3,4,6 stroke:#16A34A,stroke-width:3px
  linkStyle 1,2,5,7 stroke:#DC2626,stroke-width:2px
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
