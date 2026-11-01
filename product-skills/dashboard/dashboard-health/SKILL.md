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

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  System Health         Overall: ✅ HEALTHY          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── SERVICE STATUS ───────────────────────────────────┐    │
│  │                                                      │    │
│  │  ✅ Broker (IBKR)      Connected    Latency: 42ms    │    │
│  │  ✅ Market Data (SIP)  Streaming    Delay: <1s       │    │
│  │  ✅ momentum-mcp       Healthy      v1.2.3           │    │
│  │  ✅ Equibles MCP       Healthy      Rate: 45/100     │    │
│  │  ✅ Finviz MCP         Healthy      Rate: 12/50      │    │
│  │  ✅ PostgreSQL         Connected    Pool: 3/20       │    │
│  │  ✅ Redis              Connected    Memory: 42MB     │    │
│  │  ✅ Hermes             Running      Agents: 2        │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── DATA FRESHNESS ──────────────────────────────────┐    │
│  │                                                      │    │
│  │  Quotes:      <1s old   ✅ (threshold: 30s)         │    │
│  │  Positions:   12s old   ✅ (threshold: 60s)         │    │
│  │  Account:     45s old   ✅ (threshold: 120s)        │    │
│  │  Breadth:     3m old    ✅ (threshold: 5m)          │    │
│  │  Fundamentals: 2h old   ✅ (threshold: 24h)         │    │
│  │  Reconciled:  09:30 ET  ✅ (threshold: daily)       │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── SCHEDULED JOBS ──────────────────────────────────┐    │
│  │                                                      │    │
│  │  Morning Scan    ✅ 09:18 ET  (next: tomorrow 09:15) │    │
│  │  EOD Review      ⏳ Pending   (scheduled: 16:15 ET)  │    │
│  │  Reconciliation  ✅ 09:30 ET  (next: tomorrow 09:30) │    │
│  │  Data Validation ✅ 09:00 ET  (runs every 15m)       │    │
│  │  Watchlist Check  ✅ 09:35 ET  (runs every 5m mkt)   │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── RECENT EVENTS ───────────────────────────────────┐    │
│  │                                                      │    │
│  │  09:35  INFO   Watchlist check: 0 alerts triggered   │    │
│  │  09:30  INFO   Reconciliation: all positions match   │    │
│  │  09:18  INFO   Morning scan: 12 candidates found     │    │
│  │  09:00  INFO   Data validation: all sources PASS     │    │
│  │  08:55  INFO   Market open countdown: 35 minutes     │    │
│  │  08:50  WARN   Equibles rate limit at 80%            │    │
│  │                                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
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

```
┌── RECONCILIATION (2026-10-31 09:30:12 ET) ─────────────┐
│                                                          │
│  Positions:  ✅ Match (3 open, broker confirmed)        │
│  Orders:     ✅ Match (6 active orders)                 │
│  Cash:       ✅ Match ($18,420.00 ± $0.01)             │
│  Day P&L:    ✅ Match ($0.00 — market just opened)     │
│                                                          │
│  Discrepancies: 0                                       │
│  Duration: 1.2s                                          │
│                                                          │
│  [Run Reconciliation Now]  [View History]               │
└──────────────────────────────────────────────────────────┘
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
