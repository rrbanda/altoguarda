# Implementation Architecture — Technical Specification

> **As built:** persistence, the trading gate, quotes, and events are described in [the backend](as-built-backend.md). Redis in this repository is the short-lived quote display cache. The trading gate, peak equity, regime, and alert dedup are PostgreSQL. Events are in-process listeners plus Postgres `NOTIFY`. Sections below that specify Redis pub/sub are the original proposal, not the build.

**Status:** DRAFT  
**Resolves:** GAP-O2 (WAL), GAP-A1 (event bus), GAP-A2 (state machine),
GAP-A3 (position tagging), GAP-A4 (database schema), GAP-A5 (auth),
GAP-O4 (startup reconciliation)

---

## 1. Database Schema

### Core tables

```sql
-- Immutable audit log with hash chain
CREATE TABLE audit_events (
    id              BIGSERIAL PRIMARY KEY,
    event_id        UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    event_type      TEXT NOT NULL,       -- order.submitted, fill.confirmed, etc.
    timestamp       TIMESTAMPTZ NOT NULL DEFAULT now(),
    payload         JSONB NOT NULL,      -- event-specific data
    prev_hash       TEXT NOT NULL,       -- SHA-256 of previous event
    event_hash      TEXT NOT NULL,       -- SHA-256 of (prev_hash + payload)
    source          TEXT NOT NULL        -- which skill/service produced this
);

-- Trade proposals (from draft-trade-plan)
CREATE TABLE proposals (
    proposal_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol          TEXT NOT NULL,
    side            TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
    setup_type      TEXT NOT NULL,       -- VCP, PULLBACK, BREAKOUT, PEAD
    entry_price     NUMERIC(12,4) NOT NULL,
    stop_price      NUMERIC(12,4) NOT NULL,
    target_price    NUMERIC(12,4) NOT NULL,
    quantity        INTEGER NOT NULL,
    risk_amount     NUMERIC(12,4) NOT NULL,
    risk_pct        NUMERIC(6,4) NOT NULL,
    plan_payload    JSONB NOT NULL,      -- full trade plan
    regime_at_plan  TEXT NOT NULL,
    strategy_version TEXT NOT NULL,
    config_hash     TEXT NOT NULL,       -- hash of CONFIG.md at plan time
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ NOT NULL,
    status          TEXT NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED',
                                      'EXPIRED', 'EXECUTED', 'INVALIDATED'))
);

-- Approvals (from approve-trade)
CREATE TABLE approvals (
    approval_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id     UUID NOT NULL REFERENCES proposals(proposal_id),
    approval_hash   TEXT NOT NULL,       -- SHA-256 of 22 order fields
    approved_by     TEXT NOT NULL,       -- identity (Ed25519 pubkey or session)
    signature       TEXT,                -- Ed25519 signature (LIVE mode)
    approved_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ NOT NULL,
    consumed_at     TIMESTAMPTZ,         -- when used for order submission
    status          TEXT NOT NULL DEFAULT 'ACTIVE'
                    CHECK (status IN ('ACTIVE', 'CONSUMED', 'EXPIRED',
                                      'REVOKED', 'DRIFT_INVALIDATED'))
);

-- Orders (broker-authoritative, our tracking copy)
CREATE TABLE orders (
    id              BIGSERIAL PRIMARY KEY,
    client_order_id TEXT NOT NULL UNIQUE, -- ar-<plan_id>-<ts> (our tag)
    broker_order_id TEXT,                -- broker's ID (filled after submission)
    proposal_id     UUID REFERENCES proposals(proposal_id),
    approval_id     UUID REFERENCES approvals(approval_id),
    symbol          TEXT NOT NULL,
    side            TEXT NOT NULL,
    order_type      TEXT NOT NULL,       -- MARKET, LIMIT, STOP, STOP_LIMIT
    quantity        INTEGER NOT NULL,
    limit_price     NUMERIC(12,4),
    stop_price      NUMERIC(12,4),
    time_in_force   TEXT NOT NULL,
    broker          TEXT NOT NULL,       -- 'ibkr' or 'schwab'
    account_id      TEXT NOT NULL,
    mode            TEXT NOT NULL CHECK (mode IN ('PAPER', 'LIVE')),
    parent_order_id BIGINT REFERENCES orders(id), -- for bracket children
    bracket_role    TEXT CHECK (bracket_role IN ('ENTRY', 'STOP_LOSS', 'TAKE_PROFIT')),
    status          TEXT NOT NULL DEFAULT 'PENDING_NEW',
    filled_qty      INTEGER NOT NULL DEFAULT 0,
    avg_fill_price  NUMERIC(12,4),
    filled_at       TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    managed_by      TEXT NOT NULL DEFAULT 'altoguarda'
                    CHECK (managed_by IN ('altoguarda', 'user'))
);

-- Positions (our tracking, reconciled against broker)
CREATE TABLE positions (
    id              BIGSERIAL PRIMARY KEY,
    symbol          TEXT NOT NULL,
    quantity        INTEGER NOT NULL,
    avg_entry_price NUMERIC(12,4) NOT NULL,
    entry_order_id  BIGINT REFERENCES orders(id),
    stop_order_id   BIGINT REFERENCES orders(id),
    target_order_id BIGINT REFERENCES orders(id),
    proposal_id     UUID REFERENCES proposals(proposal_id),
    setup_type      TEXT NOT NULL,
    entry_date      DATE NOT NULL,
    regime_at_entry TEXT NOT NULL,
    initial_risk    NUMERIC(12,4) NOT NULL,
    current_stop    NUMERIC(12,4) NOT NULL,
    status          TEXT NOT NULL DEFAULT 'OPEN'
                    CHECK (status IN ('OPEN', 'CLOSED', 'PARTIAL')),
    exit_price      NUMERIC(12,4),
    exit_date       DATE,
    exit_reason     TEXT,
    r_multiple      NUMERIC(8,4),
    managed_by      TEXT NOT NULL DEFAULT 'altoguarda',
    broker          TEXT NOT NULL,
    account_id      TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Write-ahead log for crash recovery (GAP-O2)
CREATE TABLE order_wal (
    wal_id          BIGSERIAL PRIMARY KEY,
    client_order_id TEXT NOT NULL,
    intent          TEXT NOT NULL CHECK (intent IN ('SUBMIT', 'CANCEL', 'REPLACE')),
    payload         JSONB NOT NULL,      -- full order payload
    written_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    broker_response JSONB,               -- filled after broker responds
    responded_at    TIMESTAMPTZ,
    reconciled      BOOLEAN NOT NULL DEFAULT false,
    reconciled_at   TIMESTAMPTZ
);

-- Trade journal entries
CREATE TABLE journal_entries (
    id              BIGSERIAL PRIMARY KEY,
    position_id     BIGINT REFERENCES positions(id),
    symbol          TEXT NOT NULL,
    setup_type      TEXT NOT NULL,
    entry_rationale TEXT,
    exit_analysis   TEXT,
    lessons         TEXT,
    rule_adherence  JSONB,               -- checklist results
    tags            TEXT[],
    r_multiple      NUMERIC(8,4),
    would_take_again TEXT CHECK (would_take_again IN ('YES', 'NO', 'MAYBE')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Watchlist
CREATE TABLE watchlist (
    id              BIGSERIAL PRIMARY KEY,
    symbol          TEXT NOT NULL UNIQUE,
    setup_type      TEXT,
    buy_point       NUMERIC(12,4),
    alert_price     NUMERIC(12,4),
    notes           TEXT,
    added_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ,
    status          TEXT NOT NULL DEFAULT 'MONITORING'
                    CHECK (status IN ('MONITORING', 'APPROACHING', 'IN_ZONE',
                                      'TRIGGERED', 'EXPIRED', 'REMOVED'))
);

-- Configuration snapshots (versioned)
CREATE TABLE config_snapshots (
    id              BIGSERIAL PRIMARY KEY,
    version         TEXT NOT NULL,
    config_hash     TEXT NOT NULL,
    config_content  TEXT NOT NULL,        -- full CONFIG.md content
    changed_by      TEXT NOT NULL,
    change_reason   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reconciliation results
CREATE TABLE reconciliation_runs (
    id              BIGSERIAL PRIMARY KEY,
    run_type        TEXT NOT NULL CHECK (run_type IN ('STARTUP', 'PERIODIC', 'EOD', 'MANUAL')),
    broker          TEXT NOT NULL,
    positions_match BOOLEAN NOT NULL,
    orders_match    BOOLEAN NOT NULL,
    cash_match      BOOLEAN NOT NULL,
    discrepancies   JSONB,
    resolved        BOOLEAN NOT NULL DEFAULT false,
    run_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Indexes

```sql
CREATE INDEX idx_orders_symbol ON orders(symbol);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_client_id ON orders(client_order_id);
CREATE INDEX idx_positions_status ON positions(status);
CREATE INDEX idx_positions_symbol ON positions(symbol);
CREATE INDEX idx_audit_type ON audit_events(event_type);
CREATE INDEX idx_audit_timestamp ON audit_events(timestamp);
```

---

## 2. Write-Ahead Log (WAL) Protocol (GAP-O2)

### Purpose

Prevent ghost orders and duplicate submissions after crashes.

### Protocol

```
BEFORE broker call:
  1. Write intent to order_wal (client_order_id, payload)
  2. Record wal_id

MAKE broker call:
  3. Submit order to broker

AFTER broker response:
  4. Update order_wal with broker_response
  5. Update orders table
  6. Mark wal entry as reconciled

ON STARTUP (crash recovery):
  7. Query order_wal WHERE reconciled = false
  8. For each unreconciled entry:
     a. Query broker by client_order_id
     b. If broker has the order → record response, reconcile
     c. If broker does NOT have the order → it was never received, safe to retry
     d. If broker state is UNKNOWN → mark for human review
  9. Block all trading until WAL is fully reconciled
```

---

## 3. Order State Machine (GAP-A2)

### States

```
PENDING_NEW → SUBMITTED → [ACKNOWLEDGED] → PARTIALLY_FILLED → FILLED
                                          → CANCELLED
                                          → REJECTED
                                          → EXPIRED
           → FAILED (submission error)
           → UNKNOWN (timeout, crash)
```

### Valid transitions

| From | To | Triggered by |
|------|----|-------------|
| PENDING_NEW | SUBMITTED | WAL write + broker call made |
| PENDING_NEW | FAILED | Broker rejected immediately |
| SUBMITTED | ACKNOWLEDGED | Broker confirms receipt |
| SUBMITTED | UNKNOWN | Timeout (no response in 30s) |
| ACKNOWLEDGED | PARTIALLY_FILLED | Broker reports partial fill |
| ACKNOWLEDGED | FILLED | Broker reports full fill |
| ACKNOWLEDGED | CANCELLED | Cancel request confirmed |
| ACKNOWLEDGED | REJECTED | Broker rejects after initial accept |
| PARTIALLY_FILLED | FILLED | Remaining quantity fills |
| PARTIALLY_FILLED | CANCELLED | Remaining cancelled |
| UNKNOWN | (any) | Reconciliation determines actual state |

### Concurrency protection

```sql
-- Use optimistic locking with version column
ALTER TABLE orders ADD COLUMN version INTEGER NOT NULL DEFAULT 0;

-- Update only if version matches
UPDATE orders SET status = $new_status, version = version + 1
WHERE id = $id AND version = $expected_version;
-- If 0 rows affected → concurrent modification, re-read and retry
```

---

## 4. Position Ownership Tagging (GAP-A3)

### How it works

- Every order Altoguarda creates has `managed_by = 'altoguarda'` and a
  `client_order_id` starting with `ar-`.
- On reconciliation, any broker position NOT matched to an Altoguarda
  `positions` row is tagged `managed_by = 'user'`.
- Portfolio heat, concentration, and position count calculations ONLY
  include `managed_by = 'altoguarda'` positions.
- Account equity uses the FULL account value (user + Altoguarda positions).
- If user manually holds the same symbol Altoguarda wants to trade,
  flag as `CONFLICT` and require human review.

### Reconciliation matching

```
For each broker position:
  1. Check if symbol matches an OPEN Altoguarda position
  2. If yes: verify quantity matches (partial fill adjustments)
  3. If no: this is a user-managed position — track but don't manage
  4. If Altoguarda position exists but broker position doesn't:
     → Position was closed externally. Alert and mark CLOSED.
```

---

## 5. Event Bus (GAP-A1)

### Implementation: PostgreSQL LISTEN/NOTIFY + Redis pub/sub

PostgreSQL LISTEN/NOTIFY for durable events (order state changes,
fills, approvals). Redis pub/sub for ephemeral events (quote updates,
UI refresh triggers).

### Event types

| Event | Channel | Payload |
|-------|---------|---------|
| `order.submitted` | pg: `order_events` | order_id, client_order_id, symbol |
| `order.filled` | pg: `order_events` | order_id, fill_price, fill_qty |
| `order.cancelled` | pg: `order_events` | order_id, reason |
| `order.rejected` | pg: `order_events` | order_id, error_code, message |
| `position.opened` | pg: `position_events` | position_id, symbol, quantity |
| `position.closed` | pg: `position_events` | position_id, exit_price, r_multiple |
| `stop.trailed` | pg: `position_events` | position_id, old_stop, new_stop |
| `approval.requested` | pg: `approval_events` | proposal_id, symbol, expires_at |
| `approval.granted` | pg: `approval_events` | approval_id, proposal_id |
| `approval.expired` | pg: `approval_events` | approval_id |
| `alert.triggered` | pg: `alert_events` | alert_type, severity, message |
| `circuit_breaker.triggered` | pg: `alert_events` | breaker_type, current_value |
| `quote.updated` | redis: `quotes:{symbol}` | symbol, bid, ask, timestamp |
| `regime.changed` | redis: `regime` | old_regime, new_regime |
| `health.status` | redis: `health` | service, status, timestamp |

### Deduplication

Every event has a unique `event_id` (UUID). Consumers track the last
processed `event_id` and skip duplicates. PostgreSQL's `UNIQUE` constraint
on `audit_events.event_id` prevents duplicate writes.

---

## 6. Startup Reconciliation Sequence (GAP-O4)

```
STARTUP SEQUENCE (must complete before ANY trading):

1. CONNECT to broker
   - IBKR: connect to IB Gateway, wait for API ready signal
   - Schwab: verify OAuth token is valid, refresh if needed

2. REPLAY WAL
   - Query order_wal WHERE reconciled = false
   - For each: check broker state, reconcile or flag

3. RECONCILE POSITIONS
   - Get all broker positions
   - Get all Altoguarda positions (status = OPEN)
   - Match by symbol + quantity
   - Flag mismatches for human review
   - Tag unmatched broker positions as user-managed

4. RECONCILE ORDERS
   - Get all broker open orders
   - Get all Altoguarda orders (status NOT IN terminal states)
   - Match by client_order_id
   - Cancel any orphaned Altoguarda orders (no matching broker order)
   - Flag unknown broker orders as user-managed

5. VERIFY STOPS
   - For every OPEN Altoguarda position:
     - Verify a stop-loss order exists and is ACTIVE at broker
     - If missing: ALERT IMMEDIATELY, submit emergency stop

6. RECONCILE CASH
   - Compare broker cash balance to expected
   - Flag discrepancies > $1.00

7. SET TRADING STATE
   - If all reconciliations pass: enable trading
   - If ANY discrepancy is unresolved: BLOCK trading, alert human
   - Log full reconciliation result

8. RESUME NORMAL OPERATIONS
   - Start market data subscriptions
   - Start cron schedules (morning briefing, etc.)
   - Update dashboard with reconciliation status
```

---

## 7. Authentication Design (GAP-A5)

### Single-user model (V1)

Altoguarda is single-user. Auth prevents unauthorized access, not
multi-tenant isolation.

### Session authentication

```
Login flow:
  1. User navigates to dashboard
  2. Enters passphrase (or uses WebAuthn/passkey)
  3. Server creates session (HTTP-only cookie, 24-hour TTL)
  4. Session stored in PostgreSQL sessions table

Session table:
  CREATE TABLE sessions (
      session_id  TEXT PRIMARY KEY,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at  TIMESTAMPTZ NOT NULL,
      ip_address  INET,
      user_agent  TEXT
  );
```

### LIVE mode elevation

For LIVE mode trade approval, session auth is NOT sufficient.
Require Ed25519 signature:

```
Approval flow (LIVE mode):
  1. Dashboard shows proposal with approval hash
  2. User copies hash to CLI tool
  3. CLI tool signs hash with Ed25519 private key
  4. User pastes signature back into dashboard
  5. Server verifies signature against stored public key
  6. If valid: approval granted
  7. Signature is single-use (consumed on order submission)

Key management:
  - Ed25519 keypair generated during onboard-account
  - Private key stored ONLY on user's machine (never on server)
  - Public key stored in Vault
  - Key rotation procedure in emergency-procedures skill
```

### PAPER mode approval

In PAPER mode, session authentication is sufficient for approvals.
No Ed25519 signature required. Auto-approval can be enabled for
fully autonomous paper testing.
