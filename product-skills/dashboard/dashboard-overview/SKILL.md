---
name: dashboard-overview
description: >
  Main dashboard landing page providing an at-a-glance view of portfolio
  health, market regime, open positions, pending approvals, active alerts,
  and system status. The single screen a trader needs to see at market open
  to understand their situation. Always shows PAPER/LIVE mode prominently.
  Real-time via WebSocket; refreshes on reconnect. No stale data displayed
  without explicit staleness indicator.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Portfolio, Overview, Trading, Swing-Trading]
    related_skills: [morning-briefing, portfolio-risk-gate, reconcile-broker, assess-market-regime, watchlist-alerts]
---

# Dashboard Overview

**All values shown are broker-reconciled. Display `last_reconciled_at`
timestamp. If reconciliation is stale (> `DATA_ACCOUNT_MAX_AGE_SEC`),
show a degraded state banner, not cached numbers.**

**PAPER or LIVE mode badge is persistent, visible on every page, and
cannot be dismissed. Use distinct colors: blue for PAPER, red for LIVE.**

## Layout Structure

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Altoguarda        🟢 System Health    ⚙️  👤     │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ EQUITY       │  │ TODAY P&L    │  │ REGIME           │  │
│  │ $25,142.30   │  │ -$47.20     │  │ 🟡 MODERATE      │  │
│  │ +0.57%       │  │ (-0.19%)    │  │ Heat: 1.8/2.0%   │  │
│  └──────────────┘  └──────────────┘  └──────────────────┘  │
│                                                             │
│  ┌─── POSITIONS (3 open) ──────────────────────────────┐   │
│  │ AAPL  +1.2R  ▲ trailing   │ MSFT  -0.3R  ● initial │   │
│  │ NVDA  +0.5R  ▲ breakeven  │                         │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─── PENDING ────────────┐  ┌─── ALERTS ─────────────┐   │
│  │ 1 approval waiting     │  │ 2 watchlist triggers    │   │
│  │ 0 unprotected positions│  │ 0 urgent alerts         │   │
│  └────────────────────────┘  └─────────────────────────┘   │
│                                                             │
│  ┌─── CIRCUIT BREAKERS ───────────────────────────────┐    │
│  │ Daily P&L: -0.19% / -2.0% limit    ████░░░░░  OK  │    │
│  │ Drawdown:  -1.2% / -6.0% pause     ██░░░░░░░  OK  │    │
│  │ Heat:       1.8% / 2.0% max        █████████░ WARN│    │
│  └────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

## Section 1 — Header Bar

Persistent across all pages:
- **Mode badge**: `[PAPER]` (blue) or `[LIVE]` (red, with pulsing border)
- **Product name**: Altoguarda
- **System health indicator**: Green (all MCP servers healthy), Yellow
  (degraded), Red (critical server down or broker disconnect)
- **Settings gear**: Opens configuration (read-only unless owner-approved)
- **User avatar/menu**: Account info, credential status, logout

## Section 2 — Key Metrics Cards

Three primary cards, always visible:

### Equity Card
- Current total equity (broker-reconciled)
- Change from previous close ($ and %)
- Equity curve sparkline (last 30 days)
- **Never show** exact dollar amounts in external notifications (per
  `configure-notifications` data masking rules)

### Today P&L Card
- Realized + unrealized P&L for today
- Progress bar toward daily loss limit (`DAILY_LOSS_LIMIT_PCT`)
- Color: green if positive, red if negative, orange if approaching limit
- If daily loss limit triggered: red banner "NEW ENTRIES BLOCKED"

### Regime Card
- Current regime: RISK_ON / MODERATE / CAUTIOUS / OFF
- Portfolio heat: current vs maximum for current regime
- Source data freshness (SPY/QQQ/VIX/breadth timestamps)
- Click to expand → full `assess-market-regime` detail

## Section 3 — Positions Panel

Table of all open positions with real-time data:

| Column | Content | Update frequency |
|--------|---------|-----------------|
| Symbol | Ticker with company name tooltip | Static |
| Side | Always LONG (V1) | Static |
| Qty | Share count | On fill |
| Avg cost | Entry price | On fill |
| Current | Last price | Real-time (WebSocket) |
| P&L ($) | Unrealized gain/loss | Real-time |
| P&L (R) | R-multiple vs initial risk | Real-time |
| Stop | Current stop price | On update |
| Stop status | ● Initial / ▲ Trailing / ⚡ Breakeven | On update |
| Days held | Trading days since entry | Daily |
| Time stop | Days until time stop triggers | Daily |

### Position row interactions
- Click row → expand to full position detail (entry plan, approval hash,
  broker order IDs, trade journal link)
- Red highlight if position has no confirmed stop-loss (CRITICAL)
- Yellow highlight if approaching time stop
- Hover shows: entry date, setup type, R:R at entry, sector

## Section 4 — Pending Actions

### Approval queue
- Count of pending trade proposals awaiting approval
- Each shows: symbol, side, qty, entry price, stop, R:R, expiry countdown
- One-click approve (opens full approval form with hash verification)
- Auto-remove expired approvals with visual indication

### Unprotected positions
- Count of positions without confirmed stop-loss → ALWAYS zero in normal
  operation. If non-zero, show flashing red alert.

## Section 5 — Alert Feed

- Chronological list of recent alerts (last 24 hours)
- Grouped by category: URGENT (red), IMPORTANT (orange), ROUTINE (gray)
- Each alert: timestamp, symbol, event type, action taken
- Click to expand → full alert context and linked skill output
- Notification badge on the alerts icon for unread count

## Section 6 — Circuit Breaker Gauges

Visual progress bars for each circuit breaker:

| Breaker | Shows | Threshold |
|---------|-------|-----------|
| Daily P&L | Today's loss vs `DAILY_LOSS_LIMIT_PCT` | 2.0% |
| Drawdown | Current drawdown vs `MAX_DRAWDOWN_PAUSE_PCT` | 6.0% |
| Portfolio heat | Total heat vs regime-specific max | Varies |
| Open positions | Count vs `MAX_POSITIONS_*` for regime | Varies |

Colors: Green (< 50% of limit), Yellow (50-80%), Orange (80-100%), Red (breached).

## Real-Time Data

### WebSocket connection
- Primary: Hermes WebSocket for agent events, tool progress, session state
- Secondary: Broker API for real-time quotes and order updates (IBKR streaming / Schwab streaming)
- Reconnection: automatic with exponential backoff
- Stale indicator: if WebSocket disconnected > 30 seconds, show banner

### Data freshness indicators
Each data source shows a subtle timestamp:
- "Quote: 2s ago" (green)
- "Quote: 45s ago" (yellow)
- "Quote: 2m ago — STALE" (red)

## Responsive Design

| Breakpoint | Layout |
|-----------|--------|
| Desktop (≥1280px) | Full dashboard with all panels |
| Tablet (768-1279px) | Stacked cards, scrollable positions |
| Mobile (< 768px) | Single column, key metrics + position list |

## Accessibility

- All financial data readable by screen readers with proper ARIA labels
- Color is never the only indicator (always paired with text/icon)
- Keyboard navigation for all interactive elements
- High contrast mode support
- Reduced motion preference respected (no auto-scrolling charts)

## Verification

- Mode badge (PAPER/LIVE) visible on every viewport size
- All displayed values match broker reconciliation
- Stale data never shown as fresh
- Circuit breaker gauges match `portfolio-risk-gate` calculations
- Clicking any element navigates to the correct detail view
- WebSocket reconnection works without page reload
