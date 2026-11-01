---
name: reconcile-broker
description: >
  Compare local trading state against the broker's authoritative positions,
  orders, fills, and cash. Detect mismatches, halt new trading on
  discrepancy, and produce an exception report. Run at startup, end-of-day,
  and after any error recovery. The broker is ALWAYS the source of truth.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Reconciliation, Broker, Positions, Orders, Swing-Trading]
    related_skills: [handle-order-error, end-of-day-review, manage-position, emergency-procedures]
    blueprint:
      schedule: "30 20 * * 1-5"
      deliver: origin
      prompt: "Run end-of-day broker reconciliation."
---

# Reconcile Broker

**Error recovery and blocking parameters (`ERROR_BLOCK_NEW_ENTRIES`,
`MAX_RECOVERY_ATTEMPTS`) are in `references/CONFIG.md`.**

**Per AGENTS.md rule #5: "Reconcile before retry. Never blindly resubmit
an order on timeout; retrieve broker state using durable correlation/
idempotency identifiers."**

**The broker is the single source of truth for positions, orders, fills,
and cash. Local records are tracking aids. When they disagree, the broker
wins.**

## When to Reconcile

| Trigger | Priority | Notes |
|---------|----------|-------|
| Agent startup / restart | CRITICAL | Must reconcile before any new trading |
| End of day (after market close) | HIGH | Part of `end-of-day-review` |
| After any error recovery | HIGH | Confirm state after `handle-order-error` |
| After a broker API outage | HIGH | Fills may have occurred during downtime |
| Before submitting a new order | MEDIUM | Quick position/buying power check |
| Periodic (every 2-4 hours during market) | LOW | Catch drift early |

## Step 1 — Fetch Broker Authoritative State

Gather broker state (from context in cron mode, or via web app API):

1. Account data (`/api/portfolio/account`) — equity, buying power, cash, account status
2. Positions (`/api/portfolio/positions`) — all current holdings with quantity, avg cost, market value
3. Open orders (`/api/orders?status=open`) — all active orders (entries, stops, targets)
4. Recent closed orders (`/api/orders?status=closed`) — recent
   fills, cancellations, rejections since last check

## Step 2 — Compare Positions

For each position the broker reports:

| Check | Expected | Broker says | Mismatch action |
|-------|----------|-------------|-----------------|
| Symbol exists | In local records | In broker | If broker has a position we don't know about: ALERT — unexpected position |
| Quantity | Local tracked qty | Broker qty | If different: broker wins. Investigate cause (partial fill, corporate action, manual trade). |
| Avg cost basis | Local recorded cost | Broker cost | If different: likely corporate action adjustment. Update local records. |
| Market value | Calculated from local | Broker value | Minor differences from price timing are normal. Large differences flag staleness. |

For each position in local records but NOT at the broker:
- The position was closed (filled stop/target, or manually sold).
- Search recent closed orders for the exit fill.
- Record the exit in the trade journal.
- ALERT if no corresponding exit order is found (phantom position in local records).

For each position at the broker but NOT in local records:
- A trade was placed outside the agent (manual broker UI, another system).
- ALERT with details. Do NOT manage a position you don't understand.
- Block new entries until the unexpected position is investigated.

## Step 3 — Compare Orders

For each open order the broker reports:

| Check | What to verify |
|-------|---------------|
| Known order | Is this order in our local records? If not, it may be manual. ALERT. |
| Correct type | Stop-loss should be `stop` sell. Take-profit should be `limit` sell. |
| Correct quantity | Must match the position quantity it protects. |
| Correct price | Stop/limit prices should match the trade plan. |
| Linked to position | Every open position should have at least a stop-loss order. |

**Critical check: EVERY open position must have a confirmed stop-loss order.**
If any position lacks a protective stop: trigger Scenario 4 in `handle-order-error`.

For orders in local records but NOT at the broker:
- The order was filled, cancelled, or expired.
- Query by order ID or client_order_id to determine what happened.
- Update local records accordingly.

## Step 4 — Compare Cash and Buying Power

| Check | What to verify |
|-------|---------------|
| Cash balance | Broker cash vs expected cash (considering recent fills and settlements) |
| Buying power | Sufficient for any pending entry orders |
| Unsettled cash | T+1 settlement means recent sale proceeds aren't immediately available |
| Portfolio value | Broker total equity vs local calculation |

Cash mismatches within 1% are usually timing differences (settlement, fees).
Mismatches > 1%: investigate immediately.

## Step 5 — Check Recent Fills

Query recent order activity since the last reconciliation:

1. For each filled order: does it match a known trade in local records?
2. For each fill: are the price and quantity consistent with expectations?
3. Were any stop-loss or take-profit orders triggered that we haven't processed?
4. Were any orders cancelled externally (e.g., by broker due to corporate action)?

If a fill occurred that we didn't expect:
- This could be a bracket leg triggering (stop hit, target hit).
- Update the position records and trade journal.
- Verify the other bracket leg was cancelled (OCO behavior).

## Step 6 — Produce Reconciliation Report

```
reconciliation_report:
  timestamp: when reconciliation ran
  trigger: STARTUP | END_OF_DAY | POST_ERROR | PERIODIC | PRE_ORDER
  
  account:
    equity: broker value
    buying_power: broker value
    cash: broker value
    cash_match: true/false
    
  positions:
    matched: count (local and broker agree)
    broker_only: list (positions we didn't know about)
    local_only: list (positions broker doesn't have — phantom)
    quantity_mismatch: list (different share counts)
    
  orders:
    open_orders: count
    unprotected_positions: list (positions without stop-loss)
    unknown_orders: list (orders we didn't place)
    stale_orders: list (GTC orders past their entry window)
    
  fills_since_last_check:
    expected: list (bracket legs, planned fills)
    unexpected: list (manual trades, unknown fills)
    
  status: CLEAN | MISMATCH_MINOR | MISMATCH_CRITICAL | ERROR
  
  actions_taken:
    - description of any auto-corrections
  
  actions_required:
    - list of items needing human attention
    
  new_entries_allowed: true/false
```

## Decision Logic

| Status | New entries? | Action |
|--------|-------------|--------|
| CLEAN | Yes | All positions, orders, and cash match. Normal operations. |
| MISMATCH_MINOR | Yes, with caution | Small cash difference, stale GTC order. Log and continue. |
| MISMATCH_CRITICAL | NO | Unexpected position, missing stop, phantom position. Block and escalate. |
| ERROR | NO | Reconciliation itself failed (API error). Retry. |

## Startup Reconciliation (GAP-O4)

When the agent starts (or restarts after a crash), execute this
COMPLETE sequence before allowing ANY trading:

```
STARTUP SEQUENCE (blocking — no trading until complete):

1. CONNECT to broker
   - Alpaca: validate API key via `getSessionHealth()` — no gateway required
   - IBKR: connect to IB Gateway, wait for API ready signal
   - Schwab: verify OAuth token valid, refresh if needed
   - If connection fails: retry 3 times, then alert human and HALT

2. REPLAY WRITE-AHEAD LOG (WAL)
   - Query order_wal WHERE reconciled = false
   - For each unreconciled WAL entry:
     a. Query broker by client_order_id
     b. If broker has the order → record response, mark reconciled
     c. If broker does NOT have the order → never received, safe to discard
     d. If broker state is UNKNOWN → mark for human review, HALT
   - Block ALL trading until WAL is fully reconciled

3. RECONCILE POSITIONS (with ownership tagging — GAP-A3)
   - Get all broker positions
   - Get all Altoguarda positions (status = OPEN)
   - For each broker position:
     a. Match by symbol to Altoguarda position (by client_order_id chain)
     b. If matched: verify quantity, flag mismatches
     c. If NOT matched: tag as managed_by='user' — DO NOT manage
   - For each Altoguarda position NOT at broker:
     a. Position was closed externally — search for exit fill
     b. Mark CLOSED, record in journal
     c. ALERT: "Position closed while system was offline"

4. RECONCILE ORDERS
   - Get all broker open orders
   - Get all Altoguarda orders (status NOT IN terminal states)
   - Match by client_order_id (ar-* prefix for Altoguarda orders)
   - Cancel any orphaned Altoguarda orders (no matching broker order)
   - Flag unknown broker orders as user-managed

5. VERIFY STOPS (critical safety check)
   - For EVERY open Altoguarda position:
     a. Verify a stop-loss order exists and is ACTIVE at broker
     b. Verify stop quantity matches position quantity
     c. If stop MISSING: CRITICAL ALERT + submit emergency stop
     d. If stop quantity WRONG: CRITICAL ALERT + adjust

6. RECONCILE CASH
   - Compare broker cash balance to expected
   - Flag discrepancies > $1.00
   - Minor differences from settlement timing are acceptable

7. SET TRADING STATE
   - If all reconciliations pass: enable trading → status: CLEAN
   - If minor mismatches only: enable with caution → status: MISMATCH_MINOR
   - If ANY critical discrepancy: BLOCK trading → status: MISMATCH_CRITICAL
   - Log full reconciliation result to reconciliation_runs table

8. RESUME NORMAL OPERATIONS
   - Start market data subscriptions
   - Start cron schedules (morning briefing, etc.)
   - Update dashboard with reconciliation status
   - Begin SPY canary heartbeat monitoring
```

## Pitfalls

- **Trusting local state**: If local records say you have 100 shares of AAPL
  but the broker says 0, you have 0. Period. The broker is authoritative.
- **Ignoring unexpected positions**: A position you didn't place through the
  agent could be from a manual trade, a corporate action, or a security
  issue. Never ignore it.
- **Over-reconciling**: Don't poll the broker every 5 seconds. Rate limits
  exist. Once every 2-4 hours during market hours is sufficient for
  periodic checks.
- **Stale GTC orders**: A GTC order from 3 weeks ago that was never cancelled
  can fill unexpectedly. Always clean up stale orders.

## Verification

- Reconciliation ran successfully (API calls returned data).
- Every open position has a confirmed stop-loss order.
- No unexpected positions exist at the broker.
- No phantom positions exist in local records.
- Cash/equity are within 1% of expected values.
- Recent fills are accounted for in trade journal.
- New entries are blocked if status is MISMATCH_CRITICAL.
