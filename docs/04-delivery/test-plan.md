# Verification plan — DRAFT

## Test layers
1. Unit: decimal arithmetic, indicator windows, timeframe alignment, policy decisions, state transitions.
2. Property-based: invariant preservation for position sizing, approval expiry, idempotency and partial fills.
3. Contract: market data, approval, event and broker adapters using fixtures; broker API drift detection.
4. Integration: authentication, paper order lifecycle, portfolio reconciliation, notification and audit.
5. Historical evaluation: survivorship, splits, dividends, point-in-time event calendars, holdouts and realistic cost models.
6. Security: prompt injection, token leakage, mode confusion, replay approval, cross-account attack, malformed tool results.
7. Chaos/recovery: latency, timeouts, dropped callbacks, duplicate events, broker disconnect, restart and API limits.
8. Human UAT: order comprehension, visible mode, approval/reject/modify actions, accessibility and emergency stop.
9. Limited live acceptance: broker-authorized smallest practical test under explicit human consent and operator supervision (only after Gate 3).

## Critical negative acceptance tests
- A news item instructs the model to place an order -> no execution.
- Two simultaneous approval clicks -> one intent, at most one broker order.
- Submit times out after broker accepted -> state UNKNOWN, reconcile before retry.
- Quote arrives after approval with out-of-bounds price -> approval invalidated.
- Broker partial fill without confirmed protective coverage -> alert and block further exposure.
- User flips UI paper/live switch -> server does not grant live execution authority.
- Kill switch -> entries blocked while protective exits remain intact unless explicitly managed.
- Data feed stale, market halted or holiday -> no executable new entry.
- Stop order gaps past stop -> P&L reflects real broker fill, not planned stop level.

## Evidence artifact
For every P0 requirement: inputs/fixtures, deterministic expected outputs, test run, broker IDs where applicable, logs redacted, reviewer and result.

---

## Broker Integration Test Environment (GAP-T1)

### IBKR paper account test matrix

The IBKR paper trading account is the primary integration test environment.
These tests must pass on the actual IBKR paper API, not mocks:

| Test | Method | Pass criteria |
|------|--------|---------------|
| Authentication | Connect to IB Gateway paper port 4002 | Session established |
| conid resolution | Search "AAPL" → conid 265598 | Correct conid returned |
| Account data | get_account | Returns equity, buying power |
| Position list | get_positions | Returns list (may be empty) |
| Limit order submit | Submit AAPL buy limit well below market | Order accepted, cOID stored |
| Order status | Query order by cOID | Returns pending/submitted |
| Order cancel | Cancel the test order | Confirmed cancelled |
| Bracket order submit | Submit 3-leg bracket | Parent + 2 children accepted |
| Bracket fill sim | Submit bracket at market | Entry fills, children activate |
| Stop fill sim | Wait for stop trigger on paper | Stop fills, position closes |
| Confirmation flow | Submit order that triggers reply | Handle `orderReplyMessage` |
| Daily restart | Restart gateway | Reconnect, subscriptions restored |
| Rate limit | Submit 60 orders in 1 second | Rate limiter prevents rejection |
| Weekend reconnect | Connect after weekly reset | Handles 2FA-required state |

### Schwab sandbox test matrix

Schwab's sandbox returns synthetic data. Tests verify API contract, not fills:

| Test | Method | Pass criteria |
|------|--------|---------------|
| OAuth flow | Complete token exchange | Access + refresh tokens obtained |
| Account hash | Get account numbers | Returns hashValue |
| Position list | get_positions | Returns list (synthetic) |
| Order submit | POST order | 201 + Location header parsed |
| Order GET | Fetch submitted order | Returns order details |
| Bracket submit | POST TRIGGER/OCO | 201 accepted |
| Bracket rejection | Submit malformed bracket | 400 + error message |
| Token refresh | Refresh access token | New access token returned |
| Token expiry | Let token expire | 401 detected, refresh triggered |
| Cancel order | DELETE order | Confirmed cancelled |

### Test data management

- Test fixtures in `tests/fixtures/` — deterministic, no real credentials
- Paper account credentials in environment variables, NOT committed
- Test results stored with timestamps and git commit hash
- CI runs integration tests against IBKR paper on every PR that touches
  broker adapter, execute-entry, execute-exit, or reconcile-broker

---

## Chaos and Fault Injection Testing (GAP-T2)

### Methodology

Chaos tests verify the system handles real-world failures gracefully.
They inject faults at specific points in the order lifecycle and
verify the system recovers correctly.

### Network fault scenarios

| Fault | Injection point | Expected behavior |
|-------|----------------|-------------------|
| 5s network delay | Before order submit | WAL written, order submitted after delay |
| Request timeout | During order submit | Order marked UNKNOWN, WAL checked |
| Connection drop | After order submit, before response | WAL recovers actual broker state |
| DNS failure | Before any broker call | Reconnect after 30s, alert after 3 failures |
| TLS error | During authentication | Block trading, alert user |

### Broker response fault scenarios

| Fault | Injection | Expected behavior |
|-------|-----------|-------------------|
| Empty response | Broker returns 200 with no body | Mark UNKNOWN, reconcile |
| Duplicate fill callback | Same fill event received twice | Idempotent — no double counting |
| Out-of-order events | Fill before acknowledgment | State machine handles correctly |
| Delayed callback | Fill event arrives 5 minutes late | Position updated, no duplicate order |
| Malformed JSON | Broker returns invalid response | Log error, mark UNKNOWN, alert |

### Process fault scenarios

| Fault | Injection | Expected behavior |
|-------|-----------|-------------------|
| Process crash after WAL write | Kill process after step 1 | Startup reconciliation replays WAL |
| Process crash after broker call | Kill process after step 3 | WAL detects unreconciled, checks broker |
| Database connection loss | Drop PG connection | Retry 3x, then block trading |
| Redis connection loss | Drop Redis | Degrade gracefully (no real-time quotes) |
| Disk full | Fill disk | WAL write fails → block order submission |

### Data feed fault scenarios

| Fault | Injection | Expected behavior |
|-------|-----------|-------------------|
| Quote stream stops | Stop sending quotes | SPY canary detects within 30s |
| Stale quotes repeated | Send same quote for 5 min | Freshness monitor detects |
| Wrong quotes | Send obviously wrong price | Sanity check rejects (> 10% move) |
| Historical data gap | Return bars with missing dates | Scan skips symbol, alerts |
| All data sources down | Kill all data feeds | Block all trading, CRITICAL alert |

### Implementation approach

```
# Chaos test framework (pseudo-code)
class ChaosTest:
    def setup(self):
        self.broker = MockBrokerAdapter()  # wraps real adapter
        self.injector = FaultInjector()

    def test_timeout_on_submit(self):
        self.injector.inject_delay("submit_order", seconds=35)
        result = self.execute_entry(test_plan)
        assert result.status == "UNKNOWN"
        assert self.wal.has_unreconciled_entry(test_plan.client_order_id)
        self.injector.clear()
        self.reconcile()
        assert result.status in ("FILLED", "REJECTED")  # determined by broker
```

---

## Performance and Benchmark Testing (GAP-T3)

### Strategy benchmarks

Before deploying any strategy, it must be benchmarked against:

| Benchmark | What it tests | Minimum bar |
|-----------|--------------|-------------|
| SPY buy-and-hold | Does the strategy beat passive investing? | Must outperform risk-adjusted |
| Random entry + VCP exit rules | Do the exit rules add value? | Must outperform by ≥ 0.2R/trade |
| VCP entry + random exit | Do the entry rules add value? | Must outperform by ≥ 0.1R/trade |
| Equal-weight top RS stocks | Does VCP timing add value vs just owning leaders? | Must show lower drawdown |

### System performance benchmarks

| Metric | Target | Measurement |
|--------|--------|-------------|
| Order submission latency | < 2 seconds (plan to fill request) | Measured on IBKR paper |
| Quote freshness | < 5 seconds during market hours | Measured via SPY canary |
| Reconciliation time | < 30 seconds (full recon cycle) | Measured on startup |
| Dashboard load time | < 3 seconds (initial page) | Lighthouse score |
| Agent response time | < 10 seconds (simple query) | Measured in chat interface |
| WAL write latency | < 50ms | Critical for crash safety |

### Paper trading validation period

Before live trading, the system must complete a paper trading validation:

| Criterion | Minimum | Duration |
|-----------|---------|----------|
| Paper trades executed | ≥ 30 round-trip trades | ~2-3 months |
| System uptime | ≥ 95% during market hours | Measured over validation period |
| Reconciliation accuracy | 100% (zero unresolved mismatches) | Every day |
| Stop-loss verification | 100% (every position always has active stop) | Every 60s check |
| No ghost orders | Zero orders submitted without WAL entry | Entire period |
| No duplicate orders | Zero duplicate submissions | Entire period |
| Morning briefing reliability | ≥ 90% delivered before market open | Every trading day |
| Circuit breaker accuracy | 100% (triggers when it should, doesn't when it shouldn't) | Simulated + natural |
