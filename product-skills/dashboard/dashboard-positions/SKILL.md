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

```
┌─── AAPL — Apple Inc ──────────────────────────────────────┐
│                                                            │
│  Status: OPEN          Setup: VCP          Regime: RISK_ON │
│  Entry: $196.20        Avg Cost: $196.20   Qty: 85 shares │
│  Current: $199.80      P&L: +$306.00       R: +1.2R       │
│                                                            │
│  ┌── Protective Orders ──────────────────────────────────┐ │
│  │ Stop-Loss:  $190.00 (ACTIVE, broker confirmed)        │ │
│  │ Take-Profit: $208.40 (ACTIVE, broker confirmed)       │ │
│  │ Stop method: Trailing (swing-low)                     │ │
│  │ Last adjusted: 2026-10-30 14:22 ET                    │ │
│  └───────────────────────────────────────────────────────┘ │
│                                                            │
│  ┌── Trade Plan ─────────────────────────────────────────┐ │
│  │ Entry zone: $195.50-$197.00                           │ │
│  │ Initial stop: $188.00  →  Current stop: $190.00       │ │
│  │ Target 1: $208.40 (2:1 R:R)                          │ │
│  │ Risk amount: $525.70 (0.75% of equity)                │ │
│  │ Time stop: Day 4 of 15 (VCP)                          │ │
│  └───────────────────────────────────────────────────────┘ │
│                                                            │
│  ┌── Audit Trail ────────────────────────────────────────┐ │
│  │ 10/27 09:42  Proposal created  (proposal_id: abc123)  │ │
│  │ 10/27 09:43  Risk gate: ALLOW  (policy_v: 1.0)        │ │
│  │ 10/27 09:44  Approved          (hash: 7f3a...)        │ │
│  │ 10/27 09:45  Order submitted   (client_oid: def456)   │ │
│  │ 10/27 09:45  Filled 85 @ $196.20 (broker_id: ghi789) │ │
│  │ 10/27 09:45  Stop confirmed    (broker_id: jkl012)    │ │
│  │ 10/28 14:22  Stop trailed      $188.00 → $190.00     │ │
│  └───────────────────────────────────────────────────────┘ │
│                                                            │
│  [Trail Stop]  [Exit Position]  [View Journal]             │
└────────────────────────────────────────────────────────────┘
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
