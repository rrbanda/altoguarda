# Feature Spec: Alerts & Watchlist

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F13 (Alerts)

---

## 1. Purpose

Alerts deliver **actionable, deduplicated notifications** for trades, risk events, data issues, and watchlist triggers. The watchlist monitors candidate stocks approaching entry zones and triggers alerts when price reaches the buy point.

---

## 2. Alert System

### Severities

| Severity | Use |
|----------|-----|
| `CRITICAL` | Missing stop-loss, reconciliation failure, trading gate closed |
| `WARNING` | Daily loss limit approaching, position drift, stale data |
| `INFO` | Analysis complete, proposal created, watchlist trigger |

### Categories

| Category | Examples |
|----------|----------|
| `TRADE` | Proposal created, order filled, position closed |
| `RISK` | Circuit breaker triggered, heat limit approaching |
| `DATA` | Quote staleness, broker connection issue |
| `SYSTEM` | Reconciliation complete, cron job failure |
| `WATCHLIST` | Stock entering buy zone, price alert triggered |

### Deduplication

PostgreSQL unique key `alerts.dedup_key` (`category:title:symbol` plus a 5-minute bucket). Prevents spam from rapid-fire events (e.g., repeated reconciliation warnings). Redis is not in this path.

---

## 3. Watchlist

### Status Flow

```
MONITORING → APPROACHING (< 5% from buy point) → IN_ZONE (< 2%) → TRIGGERED
                                                                  → EXPIRED
                                                                  → REMOVED
```

### Background Evaluation

Runs every 30 seconds (background job):
1. Fetch current quotes for all watchlist symbols
2. Compute distance to buy point
3. Transition status based on proximity
4. Create alert on status change (APPROACHING, IN_ZONE, TRIGGERED)

---

## 4. API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/alerts` | GET | List alerts (filterable by category, acknowledged) |
| `/api/alerts` | POST | Create alert (from agent or system) |
| `/api/alerts/[id]/acknowledge` | POST | Mark alert as read |
| `/api/watchlist` | GET | List watchlist items |
| `/api/watchlist` | POST | Add to watchlist |
| `/api/watchlist/[id]` | DELETE | Remove from watchlist |

---

## 5. UI Pages

**Alerts** (`/alerts`): Notification center with severity badges, category filters, acknowledge actions, and action links (e.g., "View Proposal").

**Watchlist** (`/watchlist`): Persistent watchlist with buy point, current price, distance %, status badges, and entry zone proximity bars.

**Alert badge**: Unread count shown in sidebar and header.

---

## 6. Implementation Status

| Component | Status |
|-----------|--------|
| Alert service (CRUD + deduplication) | ✅ Built |
| Watchlist service (CRUD + status transitions) | ✅ Built |
| Background watchlist evaluation (30s) | ✅ Built |
| Alerts page | ✅ Built |
| Watchlist page | ✅ Built |
| Alert badge in sidebar | ✅ Built |
