---
name: dashboard-alerts
description: >
  Notification center and alert management interface. Shows all system
  alerts (watchlist triggers, approval requests, circuit breaker
  events, reconciliation issues, data quality warnings) with
  acknowledgment, filtering, and notification preference management.
  Central hub for all system-generated notifications.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Alerts, Notifications, Trading, Swing-Trading]
    related_skills: [configure-notifications, watchlist-alerts, emergency-procedures, portfolio-risk-gate]
---

# Dashboard — Alert Center

**Alerts are the system's voice. Every alert that requires action
should be actionable from this page. Don't make the user navigate
away to respond to an alert.**

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Alerts         3 unread    [Mark All Read]       │
├──────────┬──────────────────────────────────────────────────┤
│          │                                                  │
│ FILTERS  │  ALERTS                                          │
│ ┌──────┐ │                                                  │
│ │Unread│ │  ┌── 🔴 CRITICAL ────────────────────────────┐  │
│ │All   │ │  │ Circuit breaker: Daily loss at 1.8%       │  │
│ │      │ │  │ 10:42 ET — 0.2% from 2.0% limit           │  │
│ │─────-│ │  │ [View Risk Dashboard]  [Acknowledge]       │  │
│ │🔴 Crit│ │  └──────────────────────────────────────────┘  │
│ │🟡 Warn│ │                                                  │
│ │🔵 Info│ │  ┌── 🟡 WARNING ─────────────────────────────┐  │
│ │      │ │  │ ⏱ Trade approval expiring in 5 minutes     │  │
│ │──────│ │  │ AAPL BUY 85 — approve before 10:12 ET      │  │
│ │Trade │ │  │ [Go to Approval]  [Dismiss]                │  │
│ │System│ │  └──────────────────────────────────────────┘  │
│ │Data  │ │                                                  │
│ │Watch │ │  ┌── 🔵 INFO ────────────────────────────────┐  │
│ │      │ │  │ Watchlist: ONON entered buy zone            │  │
│ │──────│ │  │ Current: $18.42  Zone: $18.00-$18.80       │  │
│ │Today │ │  │ [View Candidate]  [Draft Plan]  [Dismiss]  │  │
│ │Week  │ │  └──────────────────────────────────────────┘  │
│ │Month │ │                                                  │
│ └──────┘ │  ┌── 🔵 INFO — read ─────────────────────────┐  │
│          │  │ Morning scan complete: 12 candidates        │  │
│          │  │ 09:18 ET                                     │  │
│          │  │ [View Candidates]                             │  │
│          │  └──────────────────────────────────────────────┘  │
│          │                                                  │
└──────────┴──────────────────────────────────────────────────┘
```

## Alert Categories

### 🔴 CRITICAL (immediate action required)
- Circuit breaker triggered (daily loss / drawdown)
- Reconciliation mismatch found
- Broker disconnected during market hours
- Position without confirmed stop-loss
- Emergency kill switch activated
- Order in UNKNOWN state
- LIVE mode credential expiry

### 🟡 WARNING (action recommended)
- Circuit breaker approaching threshold
- Trade approval expiring soon
- Data source degraded (stale quotes, MCP error)
- Unusual price movement in open position
- Rate limit approaching on API
- Cron job failed or delayed
- Earnings approaching for open position

### 🔵 INFO (informational)
- Watchlist price alert triggered
- Morning scan complete
- Order filled
- Trade approval submitted
- EOD review available
- Stop-loss trailed
- Regime change detected

## Alert Detail

Each alert includes:
- **Severity**: Critical / Warning / Info (with color + icon)
- **Category**: Trade / System / Data / Watchlist
- **Title**: Short descriptive summary
- **Detail**: Context and relevant data
- **Timestamp**: When the alert was generated
- **Read/unread**: Visual indicator (bold vs normal)
- **Actions**: Contextual buttons that navigate to relevant page
  or take inline action

## Alert Actions

### Inline actions (no navigation)
- **Acknowledge**: Mark as read, no further action
- **Dismiss**: Remove from unread (can still find in history)
- **Snooze**: Hide for N minutes (only for non-critical)

### Navigation actions
- **View Risk Dashboard** → dashboard-risk page
- **Go to Approval** → dashboard-approval with specific proposal
- **View Candidate** → dashboard-discovery with candidate selected
- **Draft Plan** → draft-trade-plan workflow for the symbol
- **Reconcile Now** → trigger reconciliation

### Escalation
- Critical alerts that are not acknowledged within 5 minutes
  re-notify via configured escalation channel
- Approval expirations escalate at 50% and 25% time remaining

## Real-Time Delivery

### In-app notifications
- Toast notification on new alert (top-right, auto-dismiss after 8s)
- Badge counter on Alerts nav item
- Critical alerts show persistent banner until acknowledged

### Push channels (from configure-notifications)
- Configured channels receive alerts based on category preferences
- Deep links back to this dashboard
- Channel-specific formatting (Telegram, email, webhook)

## Notification Preferences (inline)

Quick-access settings panel:

```
┌── Notification Preferences ──────────────────────────────┐
│                                                          │
│  Category        In-App  Push  Email  Quiet Hours        │
│  ──────────────  ──────  ────  ─────  ───────────        │
│  Critical        ✅       ✅    ✅     Override           │
│  Trade Alerts    ✅       ✅    ❌     Respect            │
│  System Health   ✅       ❌    ❌     Respect            │
│  Watchlist       ✅       ✅    ❌     Respect            │
│  Info/Summary    ✅       ❌    ❌     Respect            │
│                                                          │
│  Quiet hours: 22:00 — 07:00 ET                           │
│  Critical alerts ALWAYS override quiet hours             │
│                                                          │
│  [Save Preferences]                                       │
└──────────────────────────────────────────────────────────┘
```

## Alert History

### Retention
- All alerts stored for 90 days
- Critical alerts stored indefinitely
- Searchable by date, category, severity, symbol

### Statistics
- Alert frequency by category (chart)
- Most common alert types
- Average acknowledgment time
- Alerts per trading day trend

## Verification

- All critical alerts require explicit acknowledgment
- Alert timestamps are accurate to the second
- Unread count matches actual unread alerts
- Push notifications match in-app alerts (no silent drops)
- Quiet hours are respected for non-critical alerts
- Critical alerts always deliver regardless of quiet hours
- Escalation timers fire correctly
- Deep links navigate to the correct page/context
- Alert history is immutable (no retroactive deletion)
- Dismissed alerts remain accessible in history
