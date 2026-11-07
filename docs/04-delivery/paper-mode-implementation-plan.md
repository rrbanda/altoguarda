# Paper Mode Implementation Plan — Non-Agent Features

**Status:** DRAFT  
**Date:** 2026-10-31  
**Scope:** Make paper trading work end-to-end WITHOUT the Hermes agent.  
**Out of scope:** Agent chat, briefings, market scanning, setup evaluation,
trade plan drafting, catalyst analysis, performance explanation, backtest,
regime assessment by agent, any LIVE mode capability.

---

## What "Paper Mode Working" Means

A user can:
1. Log in to the dashboard
2. See real account equity, buying power, and cash from IBKR paper
3. See real positions (if any exist from manual IBKR trading)
4. Manually create a trade proposal (symbol, entry, stop, target, qty)
5. See risk gate approve or block the proposal
6. Approve the proposal with a button click (PAPER mode = session auth)
7. Watch the system submit a bracket order to IBKR paper
8. See the order move through states: PENDING → SUBMITTED → FILLED
9. See the position appear with real P&L updating from live quotes
10. See stops and targets working as bracket children
11. Get alerts when things happen (fills, risk warnings, stop moves)
12. See circuit breakers computed from real positions
13. Manage a watchlist with real price alerts
14. View system health (is IBKR connected? is DB up? is data fresh?)
15. Record journal entries against real trades
16. View performance stats computed from real closed trades

What a user CANNOT do (out of scope):
- Ask the agent to scan for setups
- Get AI-generated morning briefings
- Have the agent draft trade plans
- Chat with the agent about trades
- Run backtests
- Use the replay feature with real data

---

## Current State

| Layer | Status |
|-------|--------|
| UI (Next.js + React) | ✅ All 14 pages built with mock data |
| API routes | ❌ None exist |
| Database | ❌ No PostgreSQL, no schema |
| Broker adapter | ❌ No IBKR connection |
| Risk engine | ❌ No computation service |
| Auth | ❌ No sessions, no login |
| Event system | ❌ No LISTEN/NOTIFY, no alerts |
| Reconciliation | ❌ No startup or periodic reconciliation |
| Python backend | ❌ No code exists |

---

## Technology Decisions Required Before Starting

| Decision | Options | Recommendation | Why |
|----------|---------|----------------|-----|
| Backend runtime | (a) All in Next.js API routes (b) Python FastAPI + Next.js BFF | **(a) Next.js API routes** for now | Single codebase, simpler deployment. Add Python later for agent. |
| DB client | (a) Prisma (b) Drizzle (c) raw `pg` | **(b) Drizzle ORM** | Type-safe, lightweight, SQL-first. Prisma too heavy, raw pg no type safety. |
| IBKR API mode | (a) Web API (api.ibkr.com, OAuth) (b) Client Portal Gateway (localhost:5000) | **(b) Client Portal Gateway** for dev | Easier setup, no OAuth needed. Switch to Web API for production later. |
| Migrations | (a) Drizzle Kit (b) raw SQL files | **(a) Drizzle Kit** | Pairs with Drizzle ORM, version-controlled. |
| Real-time updates | (a) SSE (b) WebSocket (c) Polling | **(a) SSE + polling fallback** | SSE is simpler, sufficient for single-user. WS overkill for now. |
| State management | (a) SWR (b) TanStack Query (c) Custom | **(a) SWR** | Already used in Next.js ecosystem, simple caching/revalidation. |
| Container runtime | (a) Docker (b) Podman | **(b) Podman** | Daemonless, rootless, drop-in replacement for Docker. Same CLI (`podman compose`). |

---

## Phase 0: Infrastructure Setup

**Goal:** Database running, schema deployed, project structure in place.  
**Depends on:** Nothing  
**Verify:** `psql` can connect, all tables exist, migrations run clean.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 0.1 | Compose file | PostgreSQL 16 + Redis 7 containers via `compose.yml` (standard name, works with both `podman compose` and `docker compose`). Ports 5432, 6379. Named volumes for persistence. Run with `podman compose up -d`. |
| 0.2 | Environment configuration | `.env.local` with DB_URL, REDIS_URL, IBKR_GATEWAY_URL, SESSION_SECRET. `.env.example` without secrets. |
| 0.3 | Drizzle ORM setup | Install `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless` or `pg`. Configure `drizzle.config.ts`. |
| 0.4 | Database schema (all tables) | Translate the SQL from `implementation-architecture.md §1` into Drizzle schema files. Tables: `audit_events`, `proposals`, `approvals`, `orders`, `order_wal`, `positions`, `journal_entries`, `watchlist`, `config_snapshots`, `reconciliation_runs`, `sessions`, `alerts`. |
| 0.5 | Initial migration | Generate and run migration. Seed `config_snapshots` with current CONFIG.md content. |
| 0.6 | DB connection utility | `web/src/lib/db.ts` — Drizzle client singleton, connection pooling. |
| 0.7 | Redis connection utility | `web/src/lib/redis.ts` — ioredis client singleton. |
| 0.8 | Project structure | Create `web/src/lib/broker/`, `web/src/lib/services/`, `web/src/lib/api/`. |

**Files created:** `compose.yml`, `.env.local`, `.env.example`, `web/drizzle.config.ts`, `web/src/db/schema.ts`, `web/src/db/migrations/`, `web/src/lib/db.ts`, `web/src/lib/redis.ts`

---

## Phase 1: Auth & Session Management

**Goal:** User can log in, session is created, API routes are protected.  
**Depends on:** Phase 0 (database)  
**Verify:** Login page works. Unauthenticated API calls return 401. Session persists across page refreshes.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 1.1 | Sessions table in Drizzle schema | `session_id TEXT PK`, `created_at`, `expires_at`, `ip_address`, `user_agent`. |
| 1.2 | Auth library | `web/src/lib/auth.ts` — `createSession()`, `validateSession()`, `destroySession()`. HTTP-only cookie with 24h TTL. |
| 1.3 | Auth middleware | `web/src/lib/api/auth-guard.ts` — reads cookie, validates session, returns 401 if invalid. Usable by all API routes. |
| 1.4 | Login API route | `POST /api/auth/login` — passphrase check (bcrypt hash stored in env), creates session. |
| 1.5 | Logout API route | `POST /api/auth/logout` — destroys session, clears cookie. |
| 1.6 | Session info route | `GET /api/auth/me` — returns session info + account metadata. |
| 1.7 | Login page | `web/src/app/login/page.tsx` — passphrase input, error handling, redirect to `/`. |
| 1.8 | Auth provider | `web/src/providers/AuthProvider.tsx` — context with `user`, `isAuthenticated`, `login()`, `logout()`. |
| 1.9 | Protected route wrapper | Middleware or layout-level redirect to `/login` if no valid session. |
| 1.10 | Session expiry UX | Auto-redirect to login when session expires. Warning 5 min before. |

**Files created:** `web/src/lib/auth.ts`, `web/src/lib/api/auth-guard.ts`, `web/src/app/api/auth/login/route.ts`, `web/src/app/api/auth/logout/route.ts`, `web/src/app/api/auth/me/route.ts`, `web/src/app/login/page.tsx`, `web/src/providers/AuthProvider.tsx`

---

## Phase 2: IBKR Broker Adapter

**Goal:** System connects to IBKR Client Portal Gateway, can read account data and submit orders.  
**Depends on:** Phase 0 (redis for caching)  
**Verify:** `/api/health/broker` returns HEALTHY. Account balance matches IBKR paper account.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 2.1 | IBKR Client Portal Gateway setup | Podman container (e.g. `ghcr.io/gnzsnz/ib-gateway`) or local install. Paper mode (port 5000). Document the setup in `docs/`. |
| 2.2 | Gateway health check | Ping `/v1/api/iserver/auth/status`. Handle not-authenticated, need-reauthenticate states. |
| 2.3 | Broker adapter interface | `web/src/lib/broker/types.ts` — TypeScript interface matching `broker-adapter.md` contract. All read + write methods. |
| 2.4 | IBKR adapter implementation | `web/src/lib/broker/ibkr-adapter.ts` — implements the interface. HTTP client to Client Portal Gateway. |
| 2.5 | `authenticate()` | Verify session is valid. Auto-reauthenticate if needed. |
| 2.6 | `getAccount()` | GET `/portfolio/accounts` → parse account type, mode. |
| 2.7 | `getBalances()` | GET `/portfolio/{accountId}/summary` → cash, equity, buying power, portfolio value. |
| 2.8 | `getPositions()` | GET `/portfolio/{accountId}/positions` → open positions with cost basis, current value, P&L. |
| 2.9 | `getOpenOrders()` | GET `/iserver/account/orders` → active orders with state, fills. |
| 2.10 | `getOrder(orderId)` | GET `/iserver/account/order/status/{orderId}` → single order detail. |
| 2.11 | ConID resolver | `web/src/lib/broker/conid-resolver.ts` — symbol → conid mapping with 24h cache (Redis). Per GAP-B3 spec. |
| 2.12 | `submitOrder()` | POST `/iserver/account/{accountId}/orders` → submit with cOID for idempotency. Handle confirmation reply flow (GAP-B2). |
| 2.13 | `submitBracket()` | Submit entry + stop_loss + take_profit as linked orders using parentId/cOID. |
| 2.14 | `cancelOrder()` | DELETE `/iserver/account/{accountId}/order/{orderId}`. |
| 2.15 | `cancelAllOrders()` | Cancel all open orders for the account. |
| 2.16 | `replaceOrder()` | Modify existing order (for stop trailing). |
| 2.17 | `getQuote(symbol)` | GET `/iserver/marketdata/snapshot` → bid, ask, last, volume. |
| 2.18 | Error handling | Map IBKR error codes to our OrderStatus. Handle timeouts → UNKNOWN. Per GAP-B5. |
| 2.19 | Rate limiter | Token bucket: 50 req/sec. Queue overflow → backpressure. |
| 2.20 | Connection recovery | Detect gateway restart, reconnect, re-validate session. |

**Files created:** `web/src/lib/broker/types.ts`, `web/src/lib/broker/ibkr-adapter.ts`, `web/src/lib/broker/conid-resolver.ts`, `web/src/lib/broker/rate-limiter.ts`

### IBKR Paper Account Prerequisites

The user needs to:
1. Have an IBKR account (even paper-only)
2. Run IB Gateway via Podman (`podman run ghcr.io/gnzsnz/ib-gateway`) or install locally
3. Log in with paper trading credentials
4. Note the account ID

---

## Phase 3: Account & Portfolio (First Real Data)

**Goal:** Dashboard shows real equity, buying power, positions from IBKR paper.  
**Depends on:** Phase 1 (auth), Phase 2 (broker adapter)  
**Verify:** Overview page shows real numbers matching IBKR paper. Positions match.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 3.1 | Account API route | `GET /api/portfolio/account` → calls broker `getBalances()`, returns Account shape. |
| 3.2 | Positions API route | `GET /api/portfolio/positions` → calls broker `getPositions()`, enriches with local DB data (setup type, stop method, etc.). |
| 3.3 | Position sync service | `web/src/lib/services/position-sync.ts` — reconcile broker positions with `positions` table. Tag unmatched as `managed_by: 'user'`. |
| 3.4 | SWR hooks | `useAccount()`, `usePositions()` — poll account every 30s, positions every 15s. |
| 3.5 | Wire Overview: EquityCard | Replace `mockAccount` import with `useAccount()` hook. |
| 3.6 | Wire Overview: PnlCard | Compute daily P&L from real positions. |
| 3.7 | Wire Overview: PositionsPanel | Replace `mockPositions` with `usePositions()`. |
| 3.8 | Wire Positions page | Replace `mockPositions` import with real data. |
| 3.9 | Remove mock files | Delete `mocks/account.ts`, `mocks/positions.ts`. |

**Mock removal:** `account.ts`, `positions.ts`

---

## Phase 4: Market Quotes

**Goal:** Live price data flowing. Current prices update on positions and watchlist.  
**Depends on:** Phase 2 (broker adapter)  
**Verify:** Position current prices update every few seconds. Quote timestamps are fresh.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 4.1 | Quote service | `web/src/lib/services/quote-service.ts` — fetch quotes via IBKR `getQuote()`, cache in Redis (TTL 5s). |
| 4.2 | Quote API route | `GET /api/quotes/[symbol]` → single quote. `GET /api/quotes?symbols=AAPL,MSFT` → batch. |
| 4.3 | SSE quote stream | `GET /api/quotes/stream?symbols=...` → Server-Sent Events pushing quote updates. |
| 4.4 | IBKR market data subscription | Subscribe to streaming market data for watched symbols + open positions. Handle IBKR pacing limits. |
| 4.5 | SWR hook | `useQuote(symbol)`, `useQuotes(symbols[])` with auto-refresh. |

**Note:** IBKR paper account has delayed quotes by default. Real-time requires market data subscription ($1-4/mo per exchange). Delayed data is fine for development.

---

## Phase 5: Order Lifecycle

**Goal:** Orders can be submitted, tracked, cancelled. State machine works. Bracket orders link correctly.  
**Depends on:** Phase 2 (broker), Phase 3 (positions), Phase 4 (quotes)  
**Verify:** Submit a bracket order. See it fill. Position appears. Stops are active.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 5.1 | Order state machine | `web/src/lib/services/order-state-machine.ts` — implements transitions from `implementation-architecture.md §3`. Optimistic locking with version column. |
| 5.2 | WAL implementation | `web/src/lib/services/order-wal.ts` — write intent before broker call, write result after. Startup replay. Per `implementation-architecture.md §2`. |
| 5.3 | Order submission service | `web/src/lib/services/order-service.ts` — validates payload, writes WAL, calls broker, updates DB, emits events. |
| 5.4 | Bracket order builder | `web/src/lib/services/bracket-builder.ts` — constructs entry + stop_loss + take_profit with IBKR cOID/parentId linking. |
| 5.5 | Order fill handler | Process broker fill events → update orders table → create/update position → emit events. |
| 5.6 | Order cancellation | Cancel single order or all orders. Handle race conditions. |
| 5.7 | Order replacement | Modify stop price (for trailing). Replace via IBKR API. |
| 5.8 | Client order ID generator | `ar-{proposalId}-{timestamp}` format. Unique per 24h (IBKR requirement). |
| 5.9 | API routes | `GET /api/orders` (list, filter by status/symbol), `GET /api/orders/[id]` (detail with bracket tree), `POST /api/orders/[id]/cancel`. |
| 5.10 | Order event emitter | PostgreSQL LISTEN/NOTIFY for `order.submitted`, `order.filled`, `order.cancelled`, `order.rejected`. |
| 5.11 | SWR hooks | `useOrders(filters)`, `useOrder(id)` with real-time polling. |
| 5.12 | Wire Orders page | Replace `mockOrders` with `useOrders()`. |
| 5.13 | Remove mock | Delete `mocks/orders.ts`. |

**Mock removal:** `orders.ts`

---

## Phase 6: Risk Engine & Circuit Breakers

**Goal:** Risk metrics computed from real positions. Circuit breakers enforce limits.  
**Depends on:** Phase 3 (positions), Phase 4 (quotes), Phase 5 (orders)  
**Verify:** Circuit breakers on Overview show real values. Risk page shows real exposure.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 6.1 | Risk computation functions | `web/src/lib/services/risk-engine.ts` — pure functions: `computeHeat()`, `computeDailyPnl()`, `computeDrawdown()`, `computeConcentration()`, `checkPositionCount()`. |
| 6.2 | Circuit breaker evaluator | Compute 4 breakers: Daily P&L vs limit, Drawdown vs limit, Heat vs limit (regime-dependent), Position count vs max. Returns status: OK/WARNING/TRIGGERED. |
| 6.3 | Config reader | `web/src/lib/services/config-reader.ts` — read strategy parameters from `config_snapshots` table (or CONFIG.md fallback). |
| 6.4 | Regime classifier | `web/src/lib/services/regime-classifier.ts` — compute regime from market breadth data (SPY, VIX, breadth). Cache in Redis. |
| 6.5 | Risk gate function | `evaluateRiskGate(proposal)` → ALLOW/BLOCK with reason codes. Used by approval flow. |
| 6.6 | Cache risk in Redis | Compute risk every 30s, cache in Redis. Avoid recomputing on every API call. |
| 6.7 | API routes | `GET /api/risk/summary`, `GET /api/risk/circuit-breakers`, `GET /api/risk/concentration`. |
| 6.8 | SWR hooks | `useRiskSummary()`, `useCircuitBreakers()`. |
| 6.9 | Wire Overview: CircuitBreakers | Replace `mockCircuitBreakers` with `useCircuitBreakers()`. |
| 6.10 | Wire Overview: RegimeCard | Replace `mockRegime` with real regime from cache. |
| 6.11 | Wire Risk page | Replace all mock data with real risk API calls. |
| 6.12 | Remove mocks | Delete `mocks/circuit-breakers.ts`, `mocks/regime.ts`. |

**Mock removal:** `circuit-breakers.ts`, `regime.ts`

---

## Phase 7: Proposals & Approval Flow

**Goal:** User can create proposals manually, risk gate evaluates them, user approves, order executes.  
**Depends on:** Phase 5 (orders), Phase 6 (risk gate)  
**Verify:** Create proposal → risk gate says ALLOW → approve → bracket order submitted → fills.

### Why Manual Proposals?

Without the agent, proposals are created manually via a form. This tests:
- The approval hash mechanism
- Risk gate evaluation
- The approval → execution pipeline
- Expiry and drift detection

When the agent is added later, it calls `draft_trade_plan` which writes to
the same `proposals` table. The approval/execution flow is identical.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 7.1 | Proposal CRUD service | `web/src/lib/services/proposal-service.ts` — create, get, list, expire. Computes approval hash (SHA-256 of order fields). |
| 7.2 | Approval service | `web/src/lib/services/approval-service.ts` — create (binds to proposal hash), consume (on order submission), expire, revoke. PAPER mode: session auth only. |
| 7.3 | Drift detection | On approval, check if current price has moved > threshold from proposal price. Invalidate if drifted. |
| 7.4 | Approval → execution pipeline | Approved proposal → build bracket order payload → call order service → submit to broker. Approval consumed on successful submission. |
| 7.5 | Expiry enforcement | Background job (setInterval or cron): expire proposals past `expires_at`, expire approvals past `expires_at`. |
| 7.6 | API routes | `GET /api/proposals`, `POST /api/proposals` (create manually), `GET /api/proposals/[id]`, `POST /api/proposals/[id]/approve`, `POST /api/proposals/[id]/reject`. |
| 7.7 | Proposal creation form | UI form: symbol, entry price, stop price, target price, quantity (auto-calculated from risk %), setup type. Calls risk gate before saving. |
| 7.8 | SWR hooks | `useProposals(filters)`, `useProposal(id)`. |
| 7.9 | Wire Proposals page | Replace `mockProposals` with real data. Add approve/reject actions that call APIs. |
| 7.10 | Wire Approvals page | Show approved proposals awaiting execution. Real-time status. |
| 7.11 | Wire Overview: PendingPanel | Real pending approval count from API. |
| 7.12 | Remove mock | Delete `mocks/proposals.ts`. |

**Mock removal:** `proposals.ts`

---

## Phase 8: Reconciliation

**Goal:** System reconciles positions, orders, cash, and stops against IBKR on startup and periodically.  
**Depends on:** Phase 3 (positions), Phase 5 (orders)  
**Verify:** Manually close a position in IBKR. System detects the change within 60s and alerts.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 8.1 | Startup reconciliation | `web/src/lib/services/reconciliation.ts` — implements the 8-step startup sequence from `implementation-architecture.md §6`. Blocks trading until complete. |
| 8.2 | WAL replay | On startup: query unreconciled WAL entries → check broker state → reconcile or flag. |
| 8.3 | Position reconciliation | Broker positions ↔ local positions. Match by symbol + quantity. Tag mismatches. |
| 8.4 | Order reconciliation | Broker open orders ↔ local active orders. Match by client_order_id. |
| 8.5 | Stop verification | For every OPEN position: verify stop-loss order exists and is ACTIVE at broker. CRITICAL alert if missing. Submit emergency stop. |
| 8.6 | Cash reconciliation | Compare broker cash ↔ expected. Flag discrepancies > $1. |
| 8.7 | Periodic reconciliation | Run every 60s during market hours. Lighter than startup (no WAL replay). |
| 8.8 | EOD reconciliation | Full reconciliation + generate reconciliation_runs record. |
| 8.9 | Reconciliation API route | `GET /api/health/reconciliation` — latest reconciliation result + history. |
| 8.10 | Trading gate | `web/src/lib/services/trading-gate.ts` — global gate that blocks new orders until reconciliation passes. |

---

## Phase 9: Alerts & Notifications

**Goal:** System events generate alerts. User sees them in the dashboard.  
**Depends on:** Phase 5 (order events), Phase 6 (risk events), Phase 8 (recon events)  
**Verify:** Order fills → alert appears. Circuit breaker trips → critical alert.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 9.1 | Alerts table in schema | Already defined. Ensure Drizzle schema matches. |
| 9.2 | Alert service | `web/src/lib/services/alert-service.ts` — create, acknowledge, list, count unread. Deduplication (don't repeat same alert within cooldown). |
| 9.3 | Event listeners | Listen for PostgreSQL NOTIFY events → create alerts: `order.filled` → trade alert, `circuit_breaker.triggered` → risk alert, `position.unprotected` → critical alert, `reconciliation.mismatch` → system alert. |
| 9.4 | API routes | `GET /api/alerts`, `POST /api/alerts/[id]/acknowledge`, `GET /api/alerts/unread-count`. |
| 9.5 | SWR hooks | `useAlerts(filters)`, `useUnreadAlertCount()`. |
| 9.6 | Wire Alerts page | Replace `mockAlerts` with real data. |
| 9.7 | Wire header badge | Unread count from `useUnreadAlertCount()`. |
| 9.8 | Wire Overview: AlertFeed | Latest alerts from API. |
| 9.9 | Remove mock | Delete `mocks/alerts.ts`. |

**Mock removal:** `alerts.ts`

---

## Phase 10: Watchlist

**Goal:** User can manage watchlist. Real quotes show distance to buy point. Status updates automatically.  
**Depends on:** Phase 4 (quotes), Phase 9 (alerts for price alerts)  
**Verify:** Add a stock to watchlist. Price approaches buy point. Status changes to IN_ZONE. Alert fires.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 10.1 | Watchlist CRUD service | `web/src/lib/services/watchlist-service.ts` — add, update, remove, list. |
| 10.2 | Price alert evaluator | Compare current quote to alert price / buy point. Update status: MONITORING → APPROACHING (< 5%) → IN_ZONE (< 2%) → TRIGGERED (crossed). |
| 10.3 | Watchlist status cron | Run every 30s: evaluate all active watchlist items against current quotes. |
| 10.4 | API routes | `GET /api/watchlist`, `POST /api/watchlist`, `PATCH /api/watchlist/[id]`, `DELETE /api/watchlist/[id]`. |
| 10.5 | SWR hooks | `useWatchlist()`. |
| 10.6 | Wire Watchlist page | Replace `mockWatchlist` with real data. Add CRUD actions. |
| 10.7 | Remove mock | Delete `mocks/watchlist.ts`. |

**Mock removal:** `watchlist.ts`

---

## Phase 11: Health Monitoring

**Goal:** Dashboard shows real service health, data freshness, and cron job status.  
**Depends on:** Phase 2 (broker health), Phase 8 (reconciliation), Phase 0 (DB, Redis)  
**Verify:** Kill Redis → Health page shows Redis DOWN. Disconnect IBKR → shows IBKR DOWN.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 11.1 | Health check aggregator | `web/src/lib/services/health-service.ts` — ping DB, Redis, IBKR gateway. Aggregate status. |
| 11.2 | Data freshness tracker | Track last update time per data source (quotes, positions, orders) in Redis. Compare to max age thresholds. |
| 11.3 | Cron job registry | Register background jobs (reconciliation, watchlist eval, quote fetch) with last-run/next-run/result. |
| 11.4 | API routes | `GET /api/health`, `GET /api/health/services`, `GET /api/health/freshness`, `GET /api/health/reconciliation`. |
| 11.5 | SWR hooks | `useHealth()`, `useDataFreshness()`. |
| 11.6 | Wire Health page | Replace `mockServices`, `mockDataFreshness`, `mockCronJobs` with real data. |
| 11.7 | Wire Header: HealthDot | Aggregated status from `useHealth()`. |
| 11.8 | Remove mock | Delete `mocks/health.ts`. |

**Mock removal:** `health.ts`

---

## Phase 12: Journal & Performance

**Goal:** Journal entries stored in DB. Performance stats computed from real trade history.  
**Depends on:** Phase 3 (positions), Phase 5 (orders — for closed trades)  
**Verify:** Close a position. Journal entry can be created. Performance stats update.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 12.1 | Journal CRUD service | `web/src/lib/services/journal-service.ts` — create, update, list. Link to position_id. |
| 12.2 | Performance computation | `web/src/lib/services/performance-service.ts` — compute from closed positions: win rate, avg R, profit factor, max drawdown, expectancy, Sharpe, Sortino. |
| 12.3 | Trade results aggregation | Query closed positions → compute R-multiple, exit reason, holding days. Group by setup type, regime, month. |
| 12.4 | API routes | `GET /api/journal`, `POST /api/journal`, `PATCH /api/journal/[id]`, `GET /api/performance/stats`, `GET /api/performance/trades`. |
| 12.5 | SWR hooks | `useJournal()`, `usePerformanceStats()`, `useTradeResults()`. |
| 12.6 | Wire Journal page | Replace inline mock with real API. Add create/edit form. |
| 12.7 | Wire Performance page | Replace inline mock with real computed stats. |

---

## Phase 13: Settings & Trading Mode

**Goal:** Settings page shows real account info, strategy config, and server-controlled trading mode.  
**Depends on:** Phase 1 (auth), Phase 3 (account)  
**Verify:** Settings shows real broker, account ID, mode. Config values match CONFIG.md.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 13.1 | Config snapshot API | `GET /api/settings/config` — read latest config snapshot from DB. |
| 13.2 | Mode API | `GET /api/settings/mode` — returns current mode (PAPER/LIVE) from server environment. UI cannot change this. |
| 13.3 | Wire Settings page | Replace hardcoded values with real API data. |
| 13.4 | TradingModeProvider update | Read mode from server API instead of localStorage. Server is authoritative. |

---

## Phase 14: End-to-End Integration & Polish

**Goal:** Full paper trading lifecycle works. All mock data removed.  
**Depends on:** All previous phases  
**Verify:** Complete trade lifecycle: login → create proposal → approve → order fills → position managed → close → journal entry → performance updated.

### Tasks

| # | Task | Detail |
|---|------|--------|
| 14.1 | End-to-end lifecycle test | Script or manual: create proposal, approve, verify bracket order fills, check position tracking, check stop is active, trail stop, close position, verify P&L. |
| 14.2 | Remove remaining mocks | Delete `mocks/index.ts` and any remaining mock files. Verify no import of `@/mocks/*` in any page. |
| 14.3 | Error state UX | Every page handles: loading (skeletons), empty (EmptyState), error (error boundary with retry). |
| 14.4 | Negative path testing | Per AGENTS.md rule #6: stale data, rejected orders, partial fills, duplicate callbacks, cancelled approvals, price drift, disconnect/restart, weekend/holiday, market halt, position mismatch. |
| 14.5 | Startup sequence | On app start: connect broker → reconcile WAL → reconcile positions/orders/cash → verify stops → enable trading. Block all trading UI until complete. |
| 14.6 | Kill switch | Emergency button in UI: cancels all open entry orders, preserves protective stops, blocks new proposals. |
| 14.7 | Audit trail | Every order submission, approval, fill, stop trail, reconciliation result → `audit_events` with hash chain. |

---

## Dependency Graph

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TD
  classDef base fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  P0["0 Infrastructure"]
  P1["1 Auth"]
  P2["2 IBKR adapter"]
  P3["3 Account and portfolio"]
  P4["4 Quotes"]
  P5["5 Orders"]
  P6["6 Risk engine"]
  P7["7 Proposals and approvals"]
  P8["8 Reconciliation"]
  P9["9 Alerts"]
  P10["10 Watchlist"]
  P11["11 Health"]
  P12["12 Journal"]
  P13["13 Settings"]
  P14["14 Integration"]

  P0 ==> P1 ==> P3
  P0 ==> P2 ==> P3
  P3 ==> P4 ==> P5 ==> P6 ==> P7 ==> P8
  P8 ==> P9 ==> P14
  P8 ==> P10 ==> P14
  P8 ==> P11 ==> P14
  P8 ==> P12 ==> P14
  P8 ==> P13 ==> P14


  class P0,P14 base
  class P1,P3,P4,P5,P6,P7,P8 web
  class P2 broker
  class P9,P10,P11,P12,P13 you
```

---

## Estimated Effort by Phase

| Phase | Effort | Key Risk |
|-------|--------|----------|
| 0: Infrastructure | Small | Podman / env setup quirks |
| 1: Auth | Small | Straightforward |
| 2: IBKR Adapter | **Large** | IBKR API quirks, confirmation flow, conid resolution, rate limits |
| 3: Account & Portfolio | Medium | Position reconciliation logic |
| 4: Quotes | Medium | IBKR pacing limits, delayed vs real-time |
| 5: Orders | **Large** | State machine, WAL, bracket orders, partial fills, error handling |
| 6: Risk Engine | Medium | Regime classification, config reading |
| 7: Proposals & Approvals | **Large** | Hash computation, drift detection, expiry, execution pipeline |
| 8: Reconciliation | **Large** | Startup sequence, stop verification, mismatch handling |
| 9: Alerts | Small | Event listeners + CRUD |
| 10: Watchlist | Small | Quote integration + status transitions |
| 11: Health | Small | Aggregation + freshness tracking |
| 12: Journal & Performance | Medium | Performance computation from real trades |
| 13: Settings | Small | Config reading |
| 14: Integration | Medium | E2E testing, negative paths, polish |

**Critical path:** Phase 0 → 2 → 3 → 5 → 7 → 8 → 14

---

## What This Plan Does NOT Cover

| Out of Scope | Why | When |
|-------------|-----|------|
| Hermes agent integration | Agent features excluded per request | After paper mode works |
| Morning briefings | Agent-generated (Source B) | After agent integration |
| Market scanning | Agent skill (`scan-market`) | After agent integration |
| Setup evaluation | Agent skill (`evaluate-setup`) | After agent integration |
| Trade plan drafting | Agent skill (`draft-trade-plan`); manual proposal creation is the substitute | After agent integration |
| Candlestick charts | Requires charting library + OHLCV data pipeline | Feature 10 in feature-deep-dive-plan |
| Replay with real data | Requires historical data engine | Feature 12 |
| LIVE mode | Per AGENTS.md rule #3 — only after paper proves correct | After paper validation |
| Schwab adapter | Secondary broker — IBKR is primary | After IBKR paper works |
| Multi-user auth | V1 is single-user | Not planned for V1 |
| Mobile notifications | Push/SMS requires external service | After core works |
