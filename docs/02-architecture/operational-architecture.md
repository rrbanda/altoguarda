# Operational Architecture — Production Resilience

**Status:** DRAFT  
**Resolves:** GAP-O1 (external watchdog), GAP-O3 (IB Gateway management),
GAP-O5 (market data architecture), GAP-O6 (silent data death detection)

---

## 1. External Watchdog (GAP-O1)

### Why a guard inside the same process dies with it

If Altoguarda crashes, freezes, or loses network connectivity, ALL
internal monitoring is dead. An external watchdog is a completely
separate process (ideally on a separate machine) that monitors
Altoguarda and takes action when it fails.

### Architecture

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TD
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  App["Altoguarda<br/>agent, orders, desk"]
  Dog["Watchdog<br/>read-only broker, positions, escalation"]
  Page["Push, SMS, or phone"]

  App ==>|"heartbeat every 30s"| Dog
  Dog ==>|"alerts"| Page


  class App web
  class Dog ask
  class Page stop
```

### Watchdog responsibilities

| Check | Frequency | Action on failure |
|-------|-----------|-------------------|
| Altoguarda heartbeat | Every 30s | Alert after 3 missed beats (90s) |
| Broker connection alive | Every 60s | Alert immediately |
| Open positions have stops | Every 5 min | CRITICAL alert if any position lacks stop |
| Position PnL vs threshold | Every 60s | Alert if any position exceeds MAX_LOSS |
| Portfolio drawdown | Every 60s | Alert if drawdown exceeds CIRCUIT_BREAKER |
| Market data freshness | Every 60s | Alert if last quote > 5 min old during market hours |
| IB Gateway process alive | Every 30s | Alert + attempt restart |

### Watchdog implementation constraints

- Runs as a SEPARATE Docker container or systemd service
- Has its OWN broker connection (read-only API keys only)
- CANNOT submit orders (write access not configured)
- Has its own notification channel (not dependent on Altoguarda)
- Stores state in a lightweight SQLite database or flat file
- Starts independently — does NOT depend on Altoguarda to start
- If watchdog itself fails, use a system-level monitor (systemd, Docker restart)

### Heartbeat protocol

```python
# Altoguarda sends:
{
    "type": "heartbeat",
    "timestamp": "2026-10-31T09:30:15Z",
    "status": {
        "trading_enabled": true,
        "open_positions": 3,
        "pending_orders": 1,
        "broker_connected": true,
        "last_quote_age_seconds": 2,
        "portfolio_pnl_pct": -0.8,
        "circuit_breakers_ok": true
    }
}

# Watchdog validates:
# 1. Heartbeat arrived (process is alive)
# 2. broker_connected is true
# 3. last_quote_age is reasonable
# 4. portfolio_pnl is within limits
# 5. circuit_breakers_ok is true
```

### Alert escalation

| Level | Trigger | Channel |
|-------|---------|---------|
| INFO | Minor issues (data delayed < 2 min) | Dashboard notification |
| WARNING | Missed heartbeat, stale data | Push notification |
| CRITICAL | Position without stop, drawdown exceeded | SMS + phone call |
| EMERGENCY | Process dead, broker disconnected with open positions | Phone call (immediate) |

### Phone call integration

Use Twilio or similar for phone calls. This is the LAST line of defense.
If the watchdog calls your phone, something is seriously wrong.

---

## 2. IB Gateway Management (GAP-O3)

### The IB Gateway problem

IBKR's Client Portal Gateway or IB Gateway requires:
- Manual restart every 24 hours (session expires)
- Weekly 2FA re-authentication
- Stable Java runtime
- Port forwarding (4001/4002 for Gateway, 5000 for Client Portal)

### Gateway lifecycle

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  Start["STARTING<br/>process launching"]
  Up["CONNECTED<br/>API ready"]
  Soon["EXPIRING<br/>15 minute warning"]
  Down["EXPIRED<br/>restart and sign in again"]

  Start ==> Up ==>|"24 hours or timeout"| Soon ==> Down


  class Start web
  class Up web
  class Soon ask
  class Down stop
```

### Daily restart procedure

```
Market-hours policy:
  - NEVER restart during market hours (9:30 AM - 4:00 PM ET)
  - Restart window: 2:00 AM - 6:00 AM ET (before pre-market activity)
  - If session expires during market hours: ALERT but continue until close

Restart sequence:
  1. Verify no open orders in SUBMITTED/PARTIALLY_FILLED state
  2. Save all state to database
  3. Stop IB Gateway process
  4. Wait 10 seconds
  5. Start IB Gateway process
  6. Wait for API ready signal (timeout: 60 seconds)
  7. Run startup reconciliation sequence (see implementation-architecture.md)
  8. If reconciliation passes: resume normal operations
  9. If reconciliation fails: block trading, alert human
```

### Weekly 2FA procedure

```
Weekly 2FA (typically weekend):
  1. Watchdog detects 2FA required (Gateway returns 401)
  2. Send CRITICAL alert to user: "IBKR 2FA required"
  3. User opens IB Gateway web interface in browser
  4. User completes 2FA (IBKR mobile app or security device)
  5. Watchdog detects connection restored
  6. Run startup reconciliation
  7. Resume operations

This is a MANUAL step. It cannot be automated.
```

### Environment variable configuration

```bash
# IB Gateway
IBKR_GATEWAY_HOST=localhost
IBKR_GATEWAY_PORT=5000        # Client Portal Gateway REST API
IBKR_GATEWAY_PAPER_PORT=4002  # IB Gateway paper trading TWS API
IBKR_GATEWAY_LIVE_PORT=4001   # IB Gateway live trading TWS API

# Gateway management
IBKR_RESTART_HOUR_UTC=7       # 2 AM ET = 7 AM UTC
IBKR_RESTART_MAX_ATTEMPTS=3
IBKR_RESTART_COOLDOWN_SEC=300 # 5 min between retry attempts
```

---

## 3. Market Data Architecture (GAP-O5)

### Data sources and hierarchy

```
Primary source: IBKR market data (via IB Gateway)
  - Real-time quotes (15-second snapshot or streaming)
  - Historical bars (daily, weekly)
  - Contract details (conid, exchange, etc.)

Fallback sources (read-only, for validation):
  - Polygon.io or similar (end-of-day bars, fundamentals)
  - Free tier APIs for RS rating calculation (relative strength)
```

### Data flow

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef cache fill:#475569,stroke:#1E293B,color:#F8FAFC,stroke-width:3px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  Gw(["IBKR gateway"])
  Q["Quote service"]
  R[("Redis quote cache")]
  DB[("PostgreSQL daily bars")]
  Desk["Desk"]

  Gw ==> Q
  Q ==> R
  Q ==> DB
  R ==> Desk
  DB ==> Desk


  class Gw broker
  class Q web
  class R cache
  class DB db
  class Desk you
```

### Data freshness requirements

| Data type | Max staleness | Action if stale |
|-----------|---------------|-----------------|
| Quote (during market hours) | 60 seconds | Block new entries |
| Daily bar (pre-market) | 16 hours (prev close) | Block scanning |
| Account equity | 5 minutes | Block sizing calculations |
| Position data | 5 minutes | Block trade proposals |
| RS rating data | 7 days | Use last known, flag as stale |

### Market hours awareness

```python
MARKET_HOURS = {
    'pre_market': ('04:00', '09:30'),   # ET
    'regular':    ('09:30', '16:00'),   # ET
    'after_hours': ('16:00', '20:00'),  # ET
    'closed':     ('20:00', '04:00'),   # ET
}

# Altoguarda only trades during regular hours
# Quote freshness checks only enforced during regular hours
# After-hours data monitored for earnings gaps
```

### IBKR market data subscription management

IBKR charges for market data. Manage subscriptions carefully:

- Subscribe to quotes ONLY for:
  - Open positions (real-time stop monitoring)
  - Watchlist stocks (entry zone monitoring)
  - Active scan candidates (evaluation)
- Unsubscribe when no longer needed
- Maximum concurrent subscriptions: 100 (IBKR limit varies by plan)

---

## 4. Silent Data Death Detection (GAP-O6)

### The #1 killer of automated trading systems

The connection shows "connected" but data stopped flowing. The system
makes decisions based on stale data or simply stops scanning for
opportunities while appearing healthy.

### Detection mechanism

```python
class DataFreshnessMonitor:
    """Detects when data stops flowing even though connection is alive."""

    def __init__(self):
        self.last_quote_timestamps = {}     # symbol → last received timestamp
        self.last_bar_timestamp = None       # last daily bar received
        self.last_account_update = None      # last account data update

    def check_quote_freshness(self):
        """Run every 30 seconds during market hours."""
        now = utc_now()
        for symbol, last_ts in self.last_quote_timestamps.items():
            age_seconds = (now - last_ts).total_seconds()
            if age_seconds > QUOTE_MAX_AGE_SECONDS:  # CONFIG: 60
                yield StaleDataAlert(
                    severity='WARNING' if age_seconds < 300 else 'CRITICAL',
                    symbol=symbol,
                    age_seconds=age_seconds,
                    action='BLOCK_NEW_ENTRIES' if age_seconds > 300 else 'WARN'
                )

    def check_heartbeat_freshness(self):
        """Verify the data feed itself is alive (not just individual quotes)."""
        # Request a quote for SPY (always liquid, always trading)
        # If SPY quote doesn't arrive within 30s, data feed is dead
        spy_age = self.get_quote_age('SPY')
        if spy_age > 30:
            return DeadFeedAlert(
                severity='CRITICAL',
                message=f'SPY quote is {spy_age}s old — data feed may be dead',
                action='RECONNECT_GATEWAY'
            )

    def check_no_data_received(self):
        """Detect the case where NO quotes arrive for any symbol."""
        if not self.last_quote_timestamps:
            return DeadFeedAlert(
                severity='CRITICAL',
                message='No quotes received for any symbol',
                action='RECONNECT_GATEWAY'
            )

QUOTE_MAX_AGE_SECONDS = 60      # Individual quote staleness threshold
SPY_HEARTBEAT_INTERVAL = 30     # SPY is the canary in the coal mine
RECONNECT_AFTER_SECONDS = 120   # Attempt gateway reconnect after 2 min
MAX_RECONNECT_ATTEMPTS = 3      # Then alert human
```

### The "canary symbol" pattern

Always subscribe to SPY quotes, even if not trading it. SPY is the
most liquid US equity — if SPY quotes stop, the data feed is dead.

```
SPY quote received → data feed is alive
SPY quote NOT received for 30s → data feed is probably dead
SPY quote NOT received for 120s → data feed is definitely dead
```

### Automated response to data death

```
Detection:
  1. SPY heartbeat missed (30s)
  2. Log warning, increment miss counter

Escalation:
  3. Three consecutive misses (90s)
  4. Attempt IB Gateway reconnect
  5. Wait 30s for recovery

Recovery check:
  6. If quotes resume → clear alert, log recovery
  7. If no recovery → block all trading
  8. Alert human via watchdog (separate process)

During data death:
  - Do NOT submit any new orders
  - Do NOT modify existing orders
  - Existing stop-loss orders remain active at broker (they don't need our data)
  - Log the outage duration and any missed scan windows
```

### Post-recovery procedure

```
After data feed recovers:
  1. Verify all subscriptions are active
  2. Request fresh quotes for all monitored symbols
  3. Check for price gaps during the outage
  4. If any open position moved significantly during outage:
     a. Recalculate stop distance
     b. Alert human if position moved against us
  5. Resume normal operations only after data is confirmed fresh
```
