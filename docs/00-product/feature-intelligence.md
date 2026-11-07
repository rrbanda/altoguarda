# Feature Spec: Market Intelligence & Operations

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F01 (Market/Session Intelligence), AR-F04 (Catalyst Screening), AR-F16 (Demo/Replay)

---

## 1. Purpose

Market intelligence provides the **ambient awareness layer** — market regime, session status, data health, briefings, and operational health. It answers: *"What's the market doing, is our data fresh, and is the system healthy?"*

---

## 2. Market Regime Classification

The regime classifier determines overall market conditions using SPY trend and VIX level:

| Regime | Condition | Impact on Trading |
|--------|-----------|-------------------|
| `AGGRESSIVE` | SPY up, VIX low | Full position sizes, wider universe |
| `NORMAL` | SPY neutral, VIX normal | Standard position sizes |
| `CAUTIOUS` | SPY down or VIX elevated | Reduced sizes (0.25% vs 0.75%) |
| `DEFENSIVE` | SPY falling, VIX > 25 | New entries blocked, protect existing |

**Data sources:** SPY daily change, VIX level, breadth indicators
**Store:** one PostgreSQL snapshot from broker tape, reused for 15 minutes. Redis is not the regime store. The agent does not set the label.
**Route:** `GET /api/market/clock` (includes regime data)

---

## 3. Briefings

Agent-generated periodic reports stored durably in PostgreSQL:

| Type | Schedule | Content |
|------|----------|---------|
| `MORNING` | 8:15 AM ET | Market outlook, regime, key levels, earnings calendar |
| `EOD` | 4:15 PM ET | Day summary, position updates, action items |
| `WEEKLY` | Friday EOD | Week performance, regime changes, upcoming catalysts |
| `MONTHLY` | Month-end | Monthly stats, strategy effectiveness review |
| `QUARTERLY` | Quarter-end | Comprehensive strategy review with metrics |

**Route:** `GET /api/briefings?type=MORNING&latest=true`
**Page:** `/briefings` — displays briefing sections with status indicators

---

## 4. System Health

Monitors service health, data freshness, and cron job status:

| Check | SLA | Alert on Breach |
|-------|-----|-----------------|
| Database connectivity | < 500ms | CRITICAL |
| Redis connectivity | < 100ms | CRITICAL |
| Broker API reachable | < 2s | WARNING |
| Agent (Hermes) reachable | < 5s | WARNING |
| Quote freshness | < 15 min (market hours) | WARNING |
| Last reconciliation | < 5 min | WARNING |
| Last cron run | < expected interval × 2 | WARNING |

**Route:** `GET /api/health`
**Page:** `/health` — service status cards with freshness indicators

---

## 5. Audit Trail

Immutable event log with hash chain integrity:

```
Event N:  hash = SHA-256(prevHash + eventType + timestamp + payload)
Event N+1: prevHash = Event N's hash
```

Every significant action (proposal created, approval granted, order submitted, position reconciled) is recorded. Cannot be modified or deleted.

**Route:** `GET /api/audit` (paginated, filterable by event type)
**Page:** `/audit` — event timeline with hash verification

---

## 6. Settings & Configuration

| Setting | Control |
|---------|---------|
| Trading mode | PAPER / LIVE / DISABLED (server-enforced) |
| Kill switch | Cancel all pending entries (preserves protective stops) |
| Risk parameters | Per-trade risk %, max heat, max positions, etc. |
| Broker selection | Alpaca / IBKR |
| Strategy | SEPA/VCP parameters loaded from CONFIG.md |

**Route:** `GET /api/settings`, `PUT /api/settings`
**Page:** `/settings`

---

## 7. Implementation Status

| Component | Status |
|-----------|--------|
| Regime classifier (SPY/VIX heuristic) | ✅ Built |
| Briefing service (CRUD) | ✅ Built |
| Health service (all checks) | ✅ Built |
| Audit service (hash chain) | ✅ Built |
| Background jobs (recon 60s, watchlist 30s, expiry 60s, settlement 120s) | ✅ Built |
| Settings page | ✅ Built |
| Health page | ✅ Built |
| Briefings page | ✅ Built |
| Audit page | ✅ Built |
| Market clock route | ✅ Built |
| Agent-generated briefings (Hermes cron) | ⬜ Not yet wired |
| Catalyst screening (earnings calendar) | ⬜ Partial (via MCP tools in analysis) |
| Demo/replay page | ⬜ Placeholder built, not functional |
