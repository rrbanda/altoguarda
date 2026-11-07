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

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  subgraph filters["Filters"]
    direction TB
    F1["Unread or all"]
    F2["Critical · warning · info"]
    F3["Trade · system · data · watchlist"]
    F4["Today · week · month"]
  end
  subgraph feed["Alerts"]
    direction TB
    C["Critical"]
    W["Warning"]
    I["Info"]
    R["Info, already read"]
  end
  filters --> feed
  class F1,F2,F3,F4 you
  class C stop
  class W ask
  class I you
  class R web
  style filters fill:#EFF6FF,stroke:#1D4ED8,stroke-width:2px,color:#1E3A8A
  style feed fill:#FFF1F2,stroke:#E11D48,stroke-width:2px,color:#9F1239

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
  Pref["Notification preferences"]
  Crit["Critical · in-app, push, email · overrides quiet hours"]
  Trade["Trade alerts · in-app and push · respects quiet hours"]
  Sys["System health · in-app · respects quiet hours"]
  Watch["Watchlist · in-app and push · respects quiet hours"]
  Info["Info · in-app · respects quiet hours"]
  Quiet["Quiet hours 22:00–07:00 ET"]
  Pref --> Crit
  Pref --> Trade
  Pref --> Sys
  Pref --> Watch
  Pref --> Info
  Pref --> Quiet
  class Pref,Quiet db
  class Crit stop
  class Trade,Watch ask
  class Sys,Info web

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
