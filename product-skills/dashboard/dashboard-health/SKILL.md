---
name: dashboard-health
description: >
  System health and data quality monitoring dashboard. Shows broker
  connection status, MCP server health, data freshness indicators,
  cron job status, reconciliation results, and operational alerts.
  The single-pane-of-glass for knowing whether Altoguarda is
  operating correctly before trusting its outputs for trading
  decisions.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Health, Monitoring, Operations, MCP, Trading, Swing-Trading]
    related_skills: [validate-data, reconcile-broker, onboard-account, emergency-procedures]
---

# Dashboard — System Health

**AGENTS.md rule #4: "Fail closed when quotes, permissions, execution state,
portfolio data, risk inputs or account identity are uncertain." This page
makes the uncertainty visible. If the health dashboard shows degraded
state, no new trades should be entered.**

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
  Head["System health · overall status"]
  Svc["Service status"]
  Fresh["Data freshness"]
  Jobs["Scheduled jobs"]
  Ev["Recent events"]
  Head ==> Svc ==> Fresh ==> Jobs ==> Ev
  class Head,Svc go
  class Fresh ask
  class Jobs you
  class Ev db

```

## Section 1 — Overall Health Status

Top-level indicator:

| Status | Condition | Action |
|--------|-----------|--------|
| ✅ HEALTHY | All services up, data fresh, no alerts | Normal operation |
| ⚠️ DEGRADED | Non-critical service down or data stale | Trading allowed with caution |
| 🔴 UNHEALTHY | Broker disconnected or critical data stale | No new trades, investigate |
| ⛔ EMERGENCY | Multiple failures or reconciliation mismatch | Kill switch consideration |

## Section 2 — Service Status

### Broker Connection
- Connection state: Connected / Disconnected / Reconnecting
- Latency: round-trip time to broker API (IBKR or Schwab)
- Authentication: Token valid / expired / expiring soon
- Last successful API call and timestamp
- Rate limit usage: X of Y remaining (15-minute window)
- Account mode confirmed: PAPER or LIVE

### Market Data
- Stream state: Connected / Disconnected
- Last quote received: timestamp and symbol
- Quote delay: time between market event and receipt
- SIP subscription status: active symbols count
- After-hours awareness: "Market closed — last quotes from 16:00 ET"

### MCP Servers
For each MCP server (momentum-mcp, Equibles, Finviz):
- Health check: OK / Error / Timeout
- Version: current running version
- Rate limit: usage / max (with reset timer)
- Last successful call: timestamp
- Error rate: last 1 hour (0% normal)

### Infrastructure
- PostgreSQL: connection pool usage, disk usage, replication lag
- Redis: memory usage, connected clients, last backup
- Hermes: running agents count, message queue depth
- Docker: container health, restart counts, uptime

## Section 3 — Data Freshness

Each data source has a freshness indicator:

| Source | Threshold | Stale Action |
|--------|-----------|-------------|
| Quotes | 30 seconds | Block new entries |
| Positions | 60 seconds | Block new entries |
| Account balance | 120 seconds | Block new entries |
| Breadth data | 5 minutes | Degrade regime to CAUTIOUS |
| Fundamental data | 24 hours | Continue (warn on scans) |
| Last reconciliation | 1 trading day | Force reconciliation before trades |

Visual: each row shows a progress bar from "fresh" to "stale"
with color transition (green → yellow → red).

## Section 4 — Scheduled Jobs

### Cron Schedule (Hermes blueprints)

| Job | Schedule | Last Run | Status | Next Run |
|-----|----------|----------|--------|----------|
| Morning briefing | 09:15 ET M-F | 09:15 today | ✅ | Tomorrow |
| Market scan | 09:15 ET M-F | 09:18 today | ✅ | Tomorrow |
| Watchlist check | Every 5m (market hours) | 09:35 | ✅ | 09:40 |
| Data validation | Every 15m | 09:30 | ✅ | 09:45 |
| EOD review | 16:15 ET M-F | Yesterday | ✅ | 16:15 today |
| Reconciliation | 09:30 ET M-F | 09:30 today | ✅ | Tomorrow |
| Weekly review | Sat 10:00 ET | Last Sat | ✅ | This Sat |

### Job Details (click to expand)
- Last execution log (stdout/stderr)
- Duration
- Exit code
- Retry count
- Next scheduled run

## Section 5 — Reconciliation Status

### Last Reconciliation Results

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
  Head["Last reconciliation"]
  Pos["Positions"]
  Ord["Orders"]
  Cash["Cash"]
  Pnl["Day P&L"]
  Act["Run now · history"]
  Head --> Pos
  Head --> Ord
  Head --> Cash
  Head --> Pnl
  Head --> Act
  class Head,Act db
  class Pos,Ord,Cash,Pnl go

```

If discrepancies exist, show each one with:
- Type: position mismatch / order mismatch / cash mismatch
- Local state vs broker state
- Severity: CRITICAL (position missing) / WARNING (cash rounding)
- Resolution: automatic / needs manual intervention

## Section 6 — Event Log

Scrollable, filterable log of system events:

### Filter by level
- INFO: normal operations
- WARN: potential issues (rate limits, latency spikes)
- ERROR: failures (API errors, connection drops)
- CRITICAL: safety events (reconciliation mismatch, circuit breaker)

### Filter by category
- Broker, Data, MCP, Cron, Security, Trading

### Event detail
Each event shows: timestamp, level, category, message, and
optional structured data expandable on click.

## Section 7 — Configuration

Read-only view of system configuration:
- Mode: PAPER / LIVE
- API endpoint: IBKR (`api.ibkr.com` / `localhost:5000`) or Schwab (`api.schwabapi.com`)
- Data feed: SIP / IEX
- MCP server URLs (with credentials redacted)
- Hermes version and configuration
- CONFIG.md version hash

## Verification

- Service health checks run every 30 seconds
- Data freshness thresholds match validate-data skill
- Reconciliation results match reconcile-broker skill output
- Cron schedule matches Hermes blueprint definitions
- Rate limit tracking matches actual API usage
- Degraded state triggers visible warnings on other dashboards
- No credentials or tokens displayed (always redacted)
- Event log entries are immutable (append-only)
- Health status influences risk gate decisions
