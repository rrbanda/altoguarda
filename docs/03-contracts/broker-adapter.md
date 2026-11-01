# Broker adapter contract — DRAFT

## Purpose

The broker adapter defines a common interface that the execution gateway,
risk engine, and reconciliation services use to interact with any supported
broker. Each broker implementation maps its native API to this contract.

**Supported brokers:** IBKR (primary), Charles Schwab (secondary).  
**See:** [ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md)

## Interface methods

### Read operations (any authenticated session)
- `authenticate` / `session_health` — verify connection and token validity
- `get_account` — account type, mode (paper/live), buying power, day-trade count
- `get_balances` — cash, unsettled, equity, portfolio value
- `get_positions` — all open positions with cost basis, quantity, current value
- `get_open_orders` — all active orders with state and fill details
- `get_order(order_id)` — single order by broker ID or client order ID
- `get_fills(date_range)` — executed fills with price, quantity, timestamp
- `get_instrument(symbol)` — instrument details, tradability, lot size
- `get_tradability(symbol)` — is the symbol tradable, halted, shortable?

### Write operations (execution gateway only)
- `submit_order(approved_payload)` — submit approved order; returns broker IDs or UNKNOWN
- `submit_bracket(entry, stop_loss, take_profit)` — atomic bracket submission
- `cancel_order(order_id)` — cancel a single order
- `cancel_all_orders()` — cancel all open orders (emergency use)
- `replace_order(order_id, new_params)` — modify existing order (stop trail, etc.)

Each write returns broker-confirmed IDs or a clearly marked UNKNOWN requiring
reconciliation. Writes are never called optimistically.

## Core invariants

- Every write is routed by server-authorized `mode`, validated account, immutable
  approved payload, and idempotency identifier.
- Broker-native order IDs, client IDs, correlation IDs, parent/child/bracket
  relationships, and partial fill quantities are persisted.
- Timeouts and network failures produce UNKNOWN, **not** success/failure assumptions.
- Duplicate events are ignored idempotently; event ordering may be imperfect.
- Orders can be pending, partially filled, rejected, expired, cancelled, or
  externally altered.
- Never fabricate fills or protective coverage; broker acknowledgement and fill
  verification required.
- Verify order type capabilities and bracket behavior per broker.
- Rate limit, trading-hours restrictions, account settlement, broker warnings,
  required confirmation, and reconnection are implemented per broker.

## Broker-specific implementation notes

### IBKR adapter

| Feature | Implementation |
|---------|---------------|
| API | Web API (REST at `api.ibkr.com`) or Client Portal Gateway (`localhost:5000`) |
| Authentication | SSO bearer token (Web API) or session-based (Client Portal) |
| Paper/Live | Same API, different port: TWS live=7496/paper=7497, IBG live=4001/paper=4002 |
| Bracket orders | Single POST with `cOID` on parent, `parentId` on children |
| Order ID | `cOID` field — client-configurable, unique per 24 hours, max 64 chars |
| Idempotency | `cOID` serves as idempotency key |
| Cancel all | Cancel all orders endpoint available |
| Replace order | Supported via modify order endpoint |
| Rate limits | 50 req/sec (based on market data lines, half of line count) |
| Daily restart | IB Gateway restarts daily — system must handle reconnect |
| Weekly 2FA | Fresh login required approximately once per week after server reset |
| Contract ID | Instruments identified by `conid` (integer), not ticker symbol |
| `conid` lookup | Must resolve ticker → `conid` before order submission |
| Confirmation | Some orders trigger reply messages requiring confirmation |
| Account ID | `accountId` in path; multiple accounts possible per login |

**IBKR-specific traps:**
1. Some orders require a confirmation reply (order submission returns `orderReplyMessage`).
   System must handle the `reply_id` confirmation flow.
2. `conid` must be resolved from symbol — DO NOT use ticker directly in orders.
3. After daily restart, all WebSocket subscriptions must be re-established.
4. Paper fills are from top of book only, no deep book. Stops always simulated.
5. Maximum 6 legs per bracket/complex order.
6. Weekend server reset requires fresh 2FA login.

#### IBKR Bracket Partial Fill Handling (GAP-B1)

**The IBKR partial fill + bracket child problem:**
When a parent order partially fills (e.g., 50 of 100 shares), IBKR activates
children for the filled quantity. If the parent's remaining quantity is then
cancelled (manually or by timeout), IBKR may cancel ALL children — including
those protecting the already-filled 50 shares — leaving the position UNPROTECTED.

**Mitigation strategy:**

```
ON partial_fill(parent_order, filled_qty, remaining_qty):
  1. Record partial fill in orders table
  2. Verify child orders are ACTIVE for filled_qty
  3. If remaining parent qty is still pending:
     - DO NOT cancel remaining. Let it fill or expire naturally.
     - Monitor for further fills.
  4. If parent is DONE (filled + cancelled remainder):
     - Immediately verify stop-loss is active for filled_qty
     - If stop is missing: SUBMIT EMERGENCY STOP immediately
     - Verify take-profit is active for filled_qty
     - If take-profit missing: submit manually
  5. Log the partial fill event in audit_events
  6. Alert user: "Partial fill — {filled_qty}/{original_qty} shares filled"
```

**Defensive check (cron, every 60 seconds during market hours):**
```
For every OPEN position:
  - Query broker for active stop-loss order matching position
  - If NO stop exists: CRITICAL ALERT + submit emergency stop
  - If stop quantity != position quantity: CRITICAL ALERT
```

#### IBKR Order Confirmation Flow (GAP-B2)

```
submit_order(payload) → response

IF response contains "orderReplyMessage":
  # Broker wants confirmation (margin warning, price deviation, etc.)
  reply_id = response.reply_id
  message_text = response.orderReplyMessage

  IF message is EXPECTED warning (e.g., "This order will be executed outside RTH"):
    # Auto-confirm if the warning is in ALLOWED_CONFIRMATIONS list
    confirm_order(reply_id, confirmed=true)
  ELSE:
    # Unknown warning — do NOT auto-confirm
    # Alert human with the exact message text
    alert(CRITICAL, f"IBKR confirmation required: {message_text}")
    # Wait for human decision (approve or reject via dashboard)
    # Timeout: 5 minutes → auto-cancel

ELIF response contains "order_id":
  # Order accepted — record broker order ID
  update_order(broker_order_id=response.order_id, status=ACKNOWLEDGED)

ELIF response contains error:
  update_order(status=REJECTED, error=response.error)
```

**ALLOWED_CONFIRMATIONS (auto-confirmable warnings):**
- "This order will be submitted to the exchange" (standard)
- Margin-related warnings for positions within CONFIG limits
- No other warnings — all unknowns require human review

#### IBKR conid Resolution (GAP-B3)

```python
class ConidResolver:
    """Resolve ticker symbols to IBKR contract IDs (conid)."""

    def __init__(self):
        self.cache = {}  # symbol → (conid, resolved_at)

    def resolve(self, symbol: str) -> int:
        """Resolve symbol to conid. Cache for 24 hours."""
        if symbol in self.cache:
            conid, resolved_at = self.cache[symbol]
            if (now() - resolved_at).total_seconds() < 86400:
                return conid

        # Step 1: Search IBKR contract database
        # GET /iserver/secdef/search?symbol={symbol}
        results = ibkr_api.search_contracts(symbol)

        # Step 2: Filter to US equities only
        us_equities = [r for r in results
                       if r['assetClass'] == 'STK'
                       and r['exchange'] in ('SMART', 'NYSE', 'NASDAQ')]

        if len(us_equities) == 0:
            raise ConidResolutionError(f"No US equity found for {symbol}")

        if len(us_equities) > 1:
            # Multiple matches — use SMART routing (primary listing)
            primary = next((r for r in us_equities if r['exchange'] == 'SMART'), us_equities[0])
            conid = primary['conid']
        else:
            conid = us_equities[0]['conid']

        # Step 3: Verify the conid resolves back to the expected symbol
        details = ibkr_api.get_contract_details(conid)
        if details['symbol'] != symbol:
            raise ConidResolutionError(
                f"conid {conid} resolves to {details['symbol']}, not {symbol}")

        self.cache[symbol] = (conid, now())
        return conid
```

**conid must be resolved BEFORE any order submission. Orders with ticker
symbols instead of conid will be rejected by IBKR.**

### Schwab adapter

| Feature | Implementation |
|---------|---------------|
| API | REST at `api.schwabapi.com` (OAuth 2.0) |
| Authentication | OAuth 2.0 authorization code flow; access token 30 min, refresh 7 days |
| Paper/Live | **Live only** — no API paper trading. Sandbox is synthetic data only. |
| Bracket orders | `TRIGGER` parent → `OCO` child containing LIMIT + STOP sells |
| Order ID | No request-side ID — returned via `Location` header on 201 response |
| Idempotency | Must implement application-level deduplication (no broker support) |
| Cancel all | Cancel all orders for a specific account |
| Replace order | Supported via PUT to order endpoint |
| Rate limits | 0-120 orders/min; 120 non-order/min |
| Token refresh | Refresh token must be used before 7-day expiry; unused = re-auth |
| Fractional shares | Not supported via API |
| Account ID | Uses `hashValue` from `/trader/v1/accounts/accountNumbers`, not account number |

**Schwab-specific traps:**
1. **Resting orders reserve shares, but position data does NOT show this.**
   Before emergency liquidation: list open orders → cancel resting sells →
   wait → re-read position → then sell. `longQuantity` reports full quantity
   even while bracket holds shares.
2. Order POST returns `201` with no JSON body. Order ID is the last path
   segment of the `Location` header. Must GET the order to confirm details.
3. Bracket rejection is possible — system must fall back to plain entry +
   managed exits if `TRIGGER`/`OCO` body is rejected.
4. `session: NORMAL` only — extended hours behavior uncharacterized.
5. Numbers, not strings — `quantity`, `price`, `stopPrice` must be JSON numbers.
6. Multiple accounts per login — must explicitly select correct account hash.

#### Schwab Exit Procedure — The Resting Order Trap (GAP-B4)

**The problem:** When Altoguarda places a bracket order on Schwab, the
OCO children (stop-loss + take-profit) RESERVE the shares. `longQuantity`
still shows the full amount, but those shares are spoken for. If you submit
a SELL for the "full" quantity, it will be REJECTED because the shares are
reserved by the resting OCO orders.

**Correct exit procedure for Schwab:**

```
TO EXIT A SCHWAB BRACKET POSITION:

1. List all open orders for the account
   GET /trader/v1/accounts/{hash}/orders?status=ACTIVE

2. Identify the OCO children linked to this position
   Filter by symbol + parent order chain

3. Cancel ALL resting sell orders for this symbol
   DELETE /trader/v1/accounts/{hash}/orders/{order_id}
   Wait for 200 confirmation from each cancel

4. Wait 2 seconds for settlement

5. Re-read the position
   GET /trader/v1/accounts/{hash}
   Verify shares are now truly available

6. Submit the exit order
   POST /trader/v1/accounts/{hash}/orders

7. If step 6 is rejected with "insufficient shares":
   Wait 5 seconds, re-read position, retry ONCE
   If still rejected: CRITICAL alert to human

NEVER submit a sell without completing steps 1-5 first.
```

#### Schwab API Error Code Mapping (GAP-B5 partial)

| HTTP Status | Schwab Error | Altoguarda Action |
|-------------|-------------|-------------------|
| 201 | Success (no body) | Parse `Location` header for order ID |
| 400 | Invalid request | Log full request, mark REJECTED |
| 400 + "The instrument is not valid" | Bad symbol | Verify symbol, alert |
| 400 + "Insufficient funds" | Not enough buying power | Block, recalculate |
| 400 + "Order not accepted" | Bracket syntax error | Try plain order fallback |
| 401 | Token expired | Refresh token, retry once |
| 403 | Forbidden | Wrong account hash or permissions, alert |
| 404 | Order not found | Reconcile — order may have already filled |
| 429 | Rate limited | Backoff 30s, retry |
| 500 | Server error | Wait 60s, retry once, then alert |
| 503 | Maintenance | Block trading, alert user |

#### Schwab Token Lifecycle Management

```
Token refresh procedure:
  Access token: 30 minute TTL
  Refresh token: 7 day TTL (rolling)

  Schedule:
    - Refresh access token at 25 minutes (5 min before expiry)
    - Track refresh token age
    - At 5 days: WARNING alert ("Schwab token expires in 2 days")
    - At 6 days: CRITICAL alert ("Schwab token expires tomorrow")
    - At 6.5 days: EMERGENCY alert + block trading

  If refresh token expires:
    - Full re-authentication required (browser OAuth flow)
    - Alert user immediately
    - Block all Schwab trading until re-authenticated
```

### IBKR API Error Code Mapping (GAP-B5)

| Error Code | IBKR Message | Altoguarda Action |
|------------|-------------|-------------------|
| 200 | Success (normal response) | Record broker IDs |
| 200 + `orderReplyMessage` | Confirmation required | Handle confirm flow (see above) |
| 200 + `error` in body | Submission rejected | Parse error, mark REJECTED |
| 10006 | "Conid is not valid" | Re-resolve conid, retry once |
| 10007 | "Session expired" | Reconnect gateway, retry |
| 10009 | "Order could not be submitted" | Log full error, mark REJECTED |
| 10010 | "Order reply confirmation needed" | Handle confirm flow |
| 10011 | "Duplicate order" | cOID conflict — this order already exists |
| 10014 | "Not connected" | Reconnect gateway, reconcile WAL |
| 10020 | "Order size exceeds limit" | Reduce size, alert |
| 10148 | "Order price is outside valid range" | Price check failed, alert |
| 10187 | "Trading permissions" | Account lacks permissions, alert |
| 321 | "Server error" | Wait 30s, retry once |
| 500 | HTTP server error | Wait 60s, retry once, then alert |
| No response (timeout) | Network timeout | Mark UNKNOWN, check WAL, reconcile |

**Universal error handling rule:** If the error code is NOT in this table,
treat it as UNKNOWN. Mark the order as UNKNOWN in the database. Do NOT
retry. Alert human with the full error response.

## Adapter selection

```python
# CONFIG.md determines which adapter is instantiated
BROKER_PRIMARY = "ibkr"  # or "schwab"

# The execution gateway loads the correct adapter at startup:
if config.BROKER_PRIMARY == "ibkr":
    adapter = IBKRAdapter(config)
elif config.BROKER_PRIMARY == "schwab":
    adapter = SchwabAdapter(config)
```

Both adapters implement the same interface. The execution gateway,
risk engine, and reconciliation services interact only through the
interface — never with broker-specific types.

## Contract tests

These tests must pass for BOTH broker adapters:

1. Valid approval submits exactly once
2. Expired/revoked approval never submits
3. Simulated timeout reconciles before retry
4. Partial fill updates protective quantity
5. External manual broker order changes are reconciled
6. Wrong mode/account blocked
7. Cancel-pending race handles UNKNOWN correctly
8. Broker event duplication does not double-count fills
9. Token/session expiry detected and reported (not silent failure)
10. Bracket order children correctly linked to parent
11. Emergency cancel-all works even with resting bracket orders
12. Order state machine transitions match broker-confirmed states
13. `conid`/`hashValue` resolution is correct for target symbol

### Broker-specific tests

**IBKR only:**
- Order confirmation reply flow handled correctly
- Daily restart reconnection works without losing state
- `cOID` uniqueness enforced within 24-hour window

**Schwab only:**
- Location header parsed correctly for order ID
- Resting order reservation detected before liquidation
- 7-day token refresh monitored and alerted
- Bracket fallback to plain entry + managed exits
