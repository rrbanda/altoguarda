# Feature Deep-Dive Plan — One Feature at a Time

**Status:** DRAFT  
**Date:** 2026-10-31  
**Prerequisite reading:** implementation-architecture.md, broker-adapter.md,
runtime-agent-skills.md, system-architecture.md, stack-and-environments.md

---

## Guiding Principle

Each feature is built **end-to-end** — from database schema to API route to
UI component — before moving to the next. No more mock data for that feature
once it's done. Features are ordered by dependency: each builds on what the
previous one established.

---

## Data Source Classification

Every piece of data the UI displays comes from one of two sources. Confusing
them causes architectural mistakes. This table is the single source of truth.

### Source A — Direct API (database / broker / computed)

Data the **Next.js backend reads from PostgreSQL, Redis, or the broker
adapter** and serves via REST routes to the UI. The agent is not in the
path. This data is authoritative and real-time.

| Data | Source | API route | Refresh |
|------|--------|-----------|---------|
| Account equity, buying power, cash | Broker adapter → `get_balances` | `/api/portfolio/account` | Poll 30s |
| Open positions (qty, entry, P&L, stops) | `positions` table + broker adapter | `/api/portfolio/positions` | Poll 15s |
| Active orders (status, fills) | `orders` table + broker adapter | `/api/orders` | SSE / poll 10s |
| Current quotes (bid/ask/last) | Broker adapter → `get_quotes` | `/api/quotes/[symbol]` | WebSocket / poll 5s |
| Proposals (pending/approved/rejected) | `proposals` table | `/api/proposals` | Poll 30s |
| Approvals (active/expired/consumed) | `approvals` table | `/api/approvals` | Poll 30s |
| Circuit breakers (limits, current values) | Computed from positions + config | `/api/risk/circuit-breakers` | Poll 30s |
| Portfolio heat & risk metrics | Computed from positions + config | `/api/risk/summary` | Poll 30s |
| Watchlist items | `watchlist` table | `/api/watchlist` | Poll 60s |
| Journal entries | `journal_entries` table | `/api/journal` | On demand |
| Service health & data freshness | Redis health keys + cron status | `/api/health` | Poll 30s |
| Reconciliation results | `reconciliation_runs` table | `/api/health/reconciliation` | On demand |
| Config snapshots | `config_snapshots` table | `/api/settings/config` | On demand |
| Audit events | `audit_events` table | `/api/audit` | On demand |
| OHLCV chart data | Broker adapter / market data MCP | `/api/charts/[symbol]` | On demand |
| Trading mode (PAPER/LIVE) | Server environment + session | `/api/settings/mode` | On demand |
| Auth session | `sessions` table | `/api/auth/*` | On demand |

### Source B — Agent Output (via Hermes chat)

Data the **agent produces during a conversation** as tool call results or
structured text. This data appears inline in the chat thread — the user
asks and the agent answers. It is NOT polled; it arrives as part of a
conversation turn.

| Data | Agent skill | Tool call | Appears as |
|------|-------------|-----------|------------|
| Morning briefing content | `morning-briefing` | `morning_briefing` | Structured markdown in chat |
| EOD review content | `end-of-day-review` | `eod_review` | Structured markdown in chat |
| Weekly/monthly review | `weekly-review` / `monthly-review` | `weekly_review` | Structured markdown in chat |
| Market scan candidates | `scan-market` | `scan_market` | Rich tool card with scores |
| Setup evaluation + SEPA score | `evaluate-setup` | `evaluate_setup` | Rich tool card with checklist |
| Catalyst analysis | `analyze-catalysts` | `analyze_catalysts` | Structured text in chat |
| Risk sizing calculation | `risk-sizing` | `calculate_position_size` | Rich tool card with sizing |
| Trade plan draft | `draft-trade-plan` | `draft_trade_plan` | Structured plan in chat |
| Market regime assessment | `assess-market-regime` | `assess_regime` | Rich tool card with regime |
| Performance explanation | `explain-performance` | `explain_performance` | Text in chat |
| Strategy backtest results | `backtest-strategy` | `run_backtest` | Chart + stats in chat |

### Source C — Hybrid (agent generates, backend stores)

Some data starts as agent output, then gets persisted and served via API:

| Data | Write path | Read path |
|------|-----------|-----------|
| Proposals | Agent calls `draft_trade_plan` → writes to `proposals` table | API reads from `proposals` table |
| Journal entries | Agent calls `trade_journal` → writes to `journal_entries` | API reads from `journal_entries` |
| Watchlist additions | Agent calls `watchlist_add` → writes to `watchlist` | API reads from `watchlist` |
| Alerts | Agent/system emits events → writes to alerts | API reads alerts |
| Briefings (persisted) | Agent generates → stored in Hermes session memory | API reads from Hermes or cache |
| Regime snapshots | Agent assesses → writes to Redis/DB | API reads latest regime |

---

## Feature Order (each is end-to-end)

### Feature 1: Authentication & Session

**Why first:** Every other feature needs to know who's making the request
and whether they're authorized. No point building APIs without auth.

**Backend work:**
- PostgreSQL `sessions` table (from implementation-architecture.md §7)
- Login route: passphrase-based (V1 single-user)
- Session middleware: HTTP-only cookie, 24h TTL
- Auth guard on all API routes
- `/api/auth/login` POST — create session
- `/api/auth/logout` POST — destroy session
- `/api/auth/me` GET — return session info

**UI work:**
- Login page (`/login`)
- Auth provider with session context
- Protected route middleware
- Session expiry handling (redirect to login)

**Data flow:** Direct API only. No agent involvement.

**Mock removal:** Remove hardcoded "logged in" assumption.

---

### Feature 2: Account & Portfolio Core

**Why second:** This is the "hello world" of the trading system. If we can
show real equity, buying power, and positions from the broker, everything
else builds on it.

**Backend work:**
- Broker adapter interface (Python FastAPI service)
  - `get_account()` → account type, mode, buying power
  - `get_balances()` → cash, equity, portfolio value
  - `get_positions()` → open positions with cost basis
- PostgreSQL `positions` table — our tracking copy
- Reconciliation logic: broker positions ↔ local positions
- API routes:
  - `/api/portfolio/account` GET — account summary
  - `/api/portfolio/positions` GET — open positions with P&L
  - `/api/portfolio/equity-history` GET — equity curve data points

**UI work:**
- Wire EquityCard to real `/api/portfolio/account`
- Wire PositionsPanel to real `/api/portfolio/positions`
- Wire PnlCard to computed from real positions
- Equity sparkline from `/api/portfolio/equity-history`
- SWR hooks: `useAccount()`, `usePositions()`

**Data flow:** 100% Direct API (broker adapter → DB → API → UI).

**Mock removal:** `mocks/account.ts`, `mocks/positions.ts`

---

### Feature 3: Orders & Execution State

**Why third:** Orders are the core of the trading lifecycle. The order
state machine (§3 of implementation-architecture.md) must work before
we can build proposals or approvals.

**Backend work:**
- PostgreSQL `orders` table + state machine (PENDING_NEW → FILLED etc.)
- Write-ahead log (`order_wal` table) for crash recovery
- Broker adapter: `get_open_orders()`, `get_order()`, `get_fills()`
- Event emission on state changes (PostgreSQL LISTEN/NOTIFY)
- API routes:
  - `/api/orders` GET — list orders (with filters: status, symbol, date)
  - `/api/orders/[id]` GET — single order detail with bracket tree
  - `/api/orders/active` GET — only active/pending orders

**UI work:**
- Orders page: table with state badges, fill info, bracket tree
- Order detail drawer/modal
- Real-time order state updates (SSE or polling)
- SWR hook: `useOrders(filters)`

**Data flow:** Direct API. Orders table is broker-reconciled.

**Mock removal:** `mocks/orders.ts`

---

### Feature 4: Risk Engine & Circuit Breakers

**Why fourth:** Before any new trade can be proposed or approved, risk
limits must be computed and enforced. This is the deterministic gate.

**Backend work:**
- Risk computation service (pure functions):
  - Daily P&L vs daily loss limit
  - Drawdown from equity peak
  - Portfolio heat (sum of position risks / equity)
  - Position count vs max
  - Sector concentration
- Circuit breaker state (computed, cached in Redis)
- Config reader: reads strategy parameters from `config_snapshots`
- API routes:
  - `/api/risk/summary` GET — heat, drawdown, daily P&L, regime limits
  - `/api/risk/circuit-breakers` GET — 4 breaker states with %
  - `/api/risk/concentration` GET — sector/position breakdown

**UI work:**
- CircuitBreakers component wired to real data
- Risk page: full dashboard with all metrics
- PendingPanel: show real blocked/allowed state
- RegimeCard: real regime from DB/cache

**Data flow:** Direct API (computed from positions + config).

**Mock removal:** `mocks/circuit-breakers.ts`, `mocks/regime.ts` (partially)

---

### Feature 5: Proposals & Approval Flow

**Why fifth:** This is the core human-in-the-loop workflow. Agent creates
proposals, risk engine gates them, human approves/rejects.

**Backend work:**
- `proposals` table (already in schema) — CRUD
- `approvals` table — create, verify hash, consume
- Approval hash computation (SHA-256 of 22 order fields)
- Expiry enforcement (cron or lazy check)
- Drift detection: invalidate if price moved beyond threshold
- PAPER mode: session auth sufficient for approval
- LIVE mode: Ed25519 signature verification (future)
- API routes:
  - `/api/proposals` GET — list proposals (with status filter)
  - `/api/proposals/[id]` GET — single proposal with trade plan
  - `/api/proposals/[id]/approve` POST — approve (creates approval)
  - `/api/proposals/[id]/reject` POST — reject with reason
  - `/api/approvals/[id]` GET — approval status

**UI work:**
- Proposals page: list with status badges, quick actions
- Proposal detail page: full trade plan, approve/reject buttons
- Approval flow: hash display, confirmation dialog
- Pending count badge (sidebar + overview) wired to real data

**Data flow:** Hybrid. Agent creates proposals (Source C), UI reads
and acts on them via API (Source A).

**Mock removal:** `mocks/proposals.ts`

---

### Feature 6: Alerts & Notifications

**Why sixth:** By now the system produces real events (order fills, risk
warnings, circuit breaker trips). Alerts surface them.

**Backend work:**
- Alerts table or Redis sorted set for active alerts
- Event-driven alert creation (from PostgreSQL LISTEN/NOTIFY):
  - Circuit breaker triggered → alert
  - Order rejected → alert
  - Position unprotected → critical alert
  - Data staleness → warning alert
- Alert acknowledgment
- API routes:
  - `/api/alerts` GET — list alerts (severity, category, date)
  - `/api/alerts/[id]/acknowledge` POST — acknowledge
  - `/api/alerts/unread-count` GET — count for badges

**UI work:**
- Alert list page with severity icons, inline acknowledge
- Alert count badge in header/sidebar wired to real data
- AlertFeed in overview wired to real data

**Data flow:** Direct API. Alerts are system-generated events.

**Mock removal:** `mocks/alerts.ts`

---

### Feature 7: Watchlist & Price Alerts

**Why seventh:** Watchlist items are added by the agent (scan results)
or manually. Price alerts require quote data.

**Backend work:**
- `watchlist` table CRUD
- Quote subscription: broker adapter → Redis pub/sub
- Price alert evaluation (cron or event-driven)
- API routes:
  - `/api/watchlist` GET/POST — list and add items
  - `/api/watchlist/[id]` PATCH/DELETE — update/remove
  - `/api/quotes/[symbol]` GET — current quote
  - `/api/quotes/subscribe` SSE — streaming quotes for watched symbols

**UI work:**
- Watchlist page: table with current price, alert distance, status
- Add/edit/remove items
- Inline quote display with freshness

**Data flow:** Hybrid. Agent adds via tool calls, user manages via UI,
quotes from broker adapter.

**Mock removal:** `mocks/watchlist.ts`

---

### Feature 8: Health & System Status

**Why eighth:** By now we have a running system with broker connections,
cron jobs, and data pipelines. Health monitoring verifies it all works.

**Backend work:**
- Health check aggregator:
  - Broker connection status (ping)
  - Database connectivity
  - Redis connectivity
  - Hermes agent status
  - Data freshness per source (last quote time, last scan time)
  - Cron job status (last run, next run, success/failure)
- Reconciliation results from `reconciliation_runs`
- API routes:
  - `/api/health` GET — aggregated health status
  - `/api/health/services` GET — per-service detail
  - `/api/health/freshness` GET — data freshness matrix
  - `/api/health/reconciliation` GET — last reconciliation results

**UI work:**
- Health page: service status grid, freshness indicators, cron table
- HealthDot in header wired to real aggregated status
- FreshnessIndicator wired to real timestamps

**Data flow:** Direct API. Health is infrastructure state.

**Mock removal:** `mocks/health.ts`

---

### Feature 9: Agent Chat (real Hermes connection)

**Why ninth:** The chat UI exists with mock responses. Now connect it to
the real Hermes agent via the WebSocket relay pattern (from portal).

**Backend work:**
- Hermes client library (`lib/hermes-client.ts`):
  - Auth: login, cookie management, token caching
  - REST: session CRUD, message history
  - WebSocket: ticket acquisition, connection management
- Chat API route (`/api/chat/route.ts`):
  - POST: relay user message → Hermes WS → SSE stream back
  - Translate Hermes events to assistant-ui protocol
  - Handle: message.start/delta/complete, tool.start/complete,
    reasoning.delta, status.update, session.title, error
- Thread management routes:
  - `/api/threads` GET — list Hermes sessions
  - `/api/threads/[id]` GET/PATCH/DELETE — session CRUD
  - `/api/threads/[id]/messages` GET — message history

**UI work:**
- Replace `hermesModelAdapter` (mock) with `AssistantChatTransport`
  pointing to `/api/chat`
- Wire thread list sidebar to `/api/threads`
- History adapter for loading past messages
- Session persistence across page refreshes

**Data flow:** Agent output (Source B). The chat is the direct
interface to Hermes. Tool call results display inline.

**Mock removal:** `lib/hermes-adapter.ts` (mock responses)

---

### Feature 10: Discovery & Charting

**Why tenth:** Requires both the agent (scan results) and the broker
adapter (OHLCV data). Also needs the watchlist and proposals features
already in place.

**Backend work:**
- Market data service: OHLCV bars from broker/MCP
- Scan result caching (Redis, TTL 15min)
- API routes:
  - `/api/charts/[symbol]` GET — OHLCV data (timeframe param)
  - `/api/scan/latest` GET — cached scan results
  - `/api/scan/trigger` POST — trigger agent scan

**UI work:**
- Candlestick chart (TradingView Lightweight Charts)
- VCP pattern overlay annotations
- Volume bars, moving averages
- Candidate list from scan results
- "Evaluate" action → opens agent chat with evaluate_setup
- "Add to watchlist" action → POST to watchlist API

**Data flow:** Hybrid. Scan = agent output (cached), charts = Direct API.

---

### Feature 11: Journal, Performance & Reviews

**Why eleventh:** Requires closed positions, P&L history, and journal
data — all of which need the earlier features working.

**Backend work:**
- Performance computation service:
  - Win rate, avg R, profit factor, max drawdown
  - Equity curve computation from position history
  - Trade result aggregation (by setup type, regime, month)
- Journal CRUD
- Briefing storage/retrieval (from Hermes session memory or cache)
- API routes:
  - `/api/performance/stats` GET — aggregate stats
  - `/api/performance/equity-curve` GET — time series
  - `/api/performance/trades` GET — trade result list
  - `/api/journal` GET/POST — journal CRUD
  - `/api/briefings/[type]/[date]` GET — briefing content

**UI work:**
- Performance page: equity curve, stats cards, trade scatter
- Journal page: entry list, create/edit with tags
- Briefings page: morning/EOD/weekly renderers

**Data flow:** Mix of Direct API (stats, journal) and cached agent
output (briefings, reviews).

---

### Feature 12: Settings, Replay & Polish

**Why last:** Everything else must work first.

**Backend work:**
- Config viewer (read-only CONFIG.md rendering)
- Replay engine: load historical data, simulate pipeline
- Notification preference storage

**UI work:**
- Settings page: config display, account info, notification prefs
- Replay page: timeline controls, pipeline step viewer
- Accessibility audit (WCAG 2.1 AA)
- Performance optimization

---

## Per-Feature Checklist Template

For each feature above, the implementation follows this sequence:

```
1. Read relevant spec/skill docs
2. Design/verify database schema
3. Implement backend service logic
4. Create API routes (Next.js route handlers)
5. Write API integration tests
6. Create SWR hook or data fetching layer
7. Replace mock imports with real API calls
8. Remove mock data file when fully replaced
9. Test error states (offline, timeout, empty)
10. Test with mock broker (paper mode)
11. Update ui-implementation-plan.md status
```

---

## What NOT to Build

Per AGENTS.md rules, these are explicitly out of scope:

- Margin trading, short selling, options
- Autonomous live orders (always human approval)
- Multi-user / multi-tenant
- Payments, withdrawals, account transfers
- Real credentials in code or fixtures
- Mode switch from UI alone (server must validate)
