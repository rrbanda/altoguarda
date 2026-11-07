---
name: dashboard-positions
description: >
  Detailed positions and orders view with real-time P&L, protective order
  status, position history, and order lifecycle visualization. Shows every
  broker-confirmed order with its state machine progression. Provides
  drill-down from position to the full audit trail: proposal → approval →
  risk check → broker submission → fills → journal.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Positions, Orders, Portfolio, Trading, Swing-Trading]
    related_skills: [dashboard-overview, manage-position, reconcile-broker, execute-entry, trade-journal]
---

# Dashboard — Positions & Orders

**Every value on this page is broker-authoritative. The `last_reconciled_at`
timestamp is always visible. If stale, show degraded state banner.**

## Open Positions View

### Position Detail Card (expanded)

When a position row is clicked from the overview, show the full detail:

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  Head["Symbol<br/>status, setup, regime, entry, quantity, P&L, R"]
  Protect["Protective orders<br/>stop, target, method, last adjustment"]
  Plan["Trade plan<br/>zone, stops, target, risk, time stop"]
  Audit["Audit trail<br/>proposal, risk, approval, fill, stop updates"]
  Act["Trail stop · Exit · Journal"]
  Head ==> Protect ==> Plan ==> Audit ==> Act
  class Head you
  class Protect stop
  class Plan web
  class Audit db
  class Act ask
```

### Position Chart

Inline price chart showing:
- Entry point (green arrow)
- Current stop level (red dashed line)
- Target level (green dashed line)
- Price action since entry
- Moving averages (21 EMA, 50 SMA)
- Volume bars

Data source: broker market data API (IBKR/Schwab) or `get_historical_data` (momentum-mcp).

## Orders View

### Order Lifecycle Table

All orders (open + recent closed) with state machine visualization:

| Column | Content |
|--------|---------|
| Order ID | `client_order_id` (truncated, click to copy full) |
| Symbol | Ticker |
| Type | Market / Limit / Stop / Stop-Limit / Bracket |
| Side | BUY / SELL |
| Qty | Ordered / Filled / Remaining |
| Price | Limit or stop price |
| Status | PENDING → ACCEPTED → PARTIAL → FILLED / CANCELLED / REJECTED / EXPIRED |
| Submitted | Timestamp |
| Filled | Timestamp (if applicable) |
| Fill price | Average fill price |
| Broker ID | Broker order ID (truncated) |

### Order State Visualization

For each order, show a horizontal state machine:

```
PENDING → ACCEPTED → [PARTIAL →] FILLED
                   ↘ CANCELLED
                   ↘ REJECTED
                   ↘ EXPIRED
```

Active state highlighted. Failed states in red. Unknown states in amber
with "reconciliation needed" label.

### Bracket Order Grouping

For bracket orders, show parent and children as a tree:

```
📦 Bracket Order (client_oid: abc123)
├── 🟢 Entry BUY 85 AAPL @ MKT → FILLED $196.20
├── 🔴 Stop-Loss SELL 85 AAPL @ STOP $190.00 → ACTIVE
└── 🟢 Take-Profit SELL 85 AAPL @ LMT $208.40 → ACTIVE
```

## Closed Positions / Trade History

### Completed Trades Table

| Column | Content |
|--------|---------|
| Symbol | Ticker |
| Setup | VCP / Pullback / Breakout / PEAD |
| Entry date | When position opened |
| Exit date | When position closed |
| Entry price | Average fill |
| Exit price | Average fill |
| R-multiple | Outcome vs initial risk |
| Exit reason | Stop hit / Target hit / Time stop / Discretionary |
| Holding days | Trading days held |
| Journal | Link to trade journal entry |

### Filters
- Date range picker
- Setup type filter
- R-multiple range (losers / breakeven / winners)
- Exit reason filter
- Sort by any column

## P&L Visualization

### Equity Curve Chart
- Line chart of total equity over time
- Benchmark overlay (SPY, togglable)
- Drawdown shading (peak-to-trough highlighted)
- Paper/Live split (separate lines if both exist)
- Tooltip: date, equity, P&L, open positions count

### R-Multiple Distribution
- Histogram of trade R-multiples
- Mean R line
- Win/loss shading
- Expectancy annotation

### Trade Scatter Plot
- X: holding period (days)
- Y: R-multiple
- Color: setup type
- Size: position size (relative)
- Helps identify: do longer holds produce better R? Do VCPs outperform?

## Real-Time Updates

### WebSocket events that trigger UI updates:

| Event | Update |
|-------|--------|
| Quote update | Position current price, P&L, R-multiple |
| Order fill | Position quantity, filled orders table |
| Order cancel | Order status, bracket tree |
| Stop triggered | Position closed, move to history |
| Reconciliation | All position and order data refreshed |

### Optimistic vs confirmed updates
- Quote updates: show immediately (optimistic)
- Order status changes: show only after broker confirmation
- P&L: calculated from confirmed fills + real-time quotes
- Never show "filled" without broker confirmation

## Verification

- Every position shows broker-confirmed stop-loss status
- Bracket order children are correctly linked to parent
- Closed trades show accurate R-multiples matching trade journal
- Equity curve matches broker portfolio history
- Order state machine reflects actual broker-confirmed order states
- No stale quotes displayed as current
- Position detail audit trail is complete and chronologically correct
