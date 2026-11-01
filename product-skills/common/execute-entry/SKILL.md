---
name: execute-entry
description: >
  Submit an approved trade plan to the broker as a bracket order, confirm the
  fill, verify protective exit orders are active, and handle partial fills.
  This is the bridge between draft-trade-plan (proposal) and manage-position
  (monitoring). Requires prior human approval. Uses the trading system
  for all broker interactions. Never submits without a valid, non-expired
  approval. Supports IBKR and Schwab via the web app API interface.
version: 0.2.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Execution, Orders, Broker, IBKR, Schwab, Swing-Trading]
    related_skills: [draft-trade-plan, handle-order-error, manage-position, reconcile-broker]
---

# Execute Entry

**Per AGENTS.md rule #2: "An LLM may propose or explain plans but must not
hold live broker order credentials or call live order submission." This
skill is invoked only after `approve-trade` has confirmed human approval.**

**Per AGENTS.md rule #5: "Reconcile before retry. Never blindly resubmit
an order on timeout."**

**All broker parameters (GTC duration, bracket constraints, drift limits) are
in `references/CONFIG.md`. Read that file for current thresholds.**

This skill bridges the gap between an approved trade plan and an open position.
It is the ONLY skill that submits orders to the broker.

## Prerequisites — ALL must be true

1. A trade plan exists from `draft-trade-plan` with all fields populated.
2. Human approval was explicitly granted for this exact plan.
3. The approval has NOT expired (check `valid_until` timestamp).
4. Market regime has not changed to RISK_OFF since approval.
5. The market is currently open or will open within the entry window.

If ANY prerequisite fails, DO NOT SUBMIT. Return the failing condition.

## Step 1 — Pre-Submission Validation

Before any order activity, run these final checks via the trading system:

### 1a. Account readiness

Check account data (from context or `/api/portfolio/account`):
- Account status must be active and trading-enabled.
- Buying power must be >= the planned `position_value`.
- **IBKR**: Check `accountReady` flag. Note `dayTradesRemaining` for PDT.
- **Schwab**: Check account is not restricted. Note `roundTrips` for PDT.

If any check fails, ABORT and return the reason. Do NOT submit.

### 1b. Price drift check

Get the current quote (from context or `/api/quotes/{symbol}`) for the planned symbol:
- Compare current bid/ask midpoint to the planned `entry_price`.
- If the current price has drifted more than `DQ_ENTRY_DRIFT_MAX_PCT`
  (see CONFIG.md, default 2%) from the planned entry, the plan is STALE.
  Return DRIFT_EXCEEDED and require re-evaluation or re-approval.
- **IBKR**: Must resolve symbol to `conid` first if not cached.

For LIMIT orders: the current ask should be at or near the limit price.
For BUY STOP orders: the current price should be BELOW the stop trigger.

### 1c. Position conflict check

Check open positions (from context or `/api/portfolio/positions`):
- Verify no existing Altoguarda-managed position in the same symbol.
- Count sector exposure to confirm concentration limits.
- Note: user may have non-Altoguarda positions — filter by tracking.

Check open orders (from context or `/api/orders?status=open`):
- Verify no pending Altoguarda order for the same symbol.

### 1d. Market session check

Call `GET /api/market/clock` to check market status:

```json
{
  "is_open": true,
  "next_close": "2026-11-02T16:00:00-05:00",
  "next_open": "2026-11-02T09:30:00-05:00",
  "timestamp": "2026-11-02T10:15:00-05:00"
}
```

- If `is_open` is `false`, do NOT submit market orders.
  - If `next_open` is within the entry window, queue a limit order with
    appropriate time-in-force (`day` or `opg` for market-on-open).
  - If `next_open` is NOT within the entry window, ABORT and reschedule.
- **IBKR**: Bracket orders support `outsideRTH: true` but Altoguarda
  restricts entries to regular hours by default.
- **Schwab**: Use `session: NORMAL` only.
- **Alpaca**: Use `extended_hours: true` ONLY for limit/GTC orders in
  pre-market (4am-9:30am) or after-hours (4pm-8pm) if explicitly approved.

### 1e. Final portfolio heat check

Recalculate portfolio heat with current positions (prices may have changed
since the plan was drafted). If heat would exceed the regime limit after
adding this trade, ABORT.

## Step 2 — Construct and Submit the Bracket Order

The execution gateway submits bracket orders with the broker-appropriate format:

### Alpaca bracket format (V1 paper default):
```json
{
  "symbol": "<ticker>",
  "qty": "<from plan>",
  "side": "buy",
  "type": "limit",
  "time_in_force": "day",
  "order_class": "bracket",
  "client_order_id": "srb-<plan_id>-<timestamp>",
  "limit_price": "<entry price>",
  "take_profit": {
    "limit_price": "<target price>"
  },
  "stop_loss": {
    "stop_price": "<stop price>"
  }
}
```

Alpaca returns the parent order with linked legs. Child order IDs are
derived from the parent. `client_order_id` provides idempotency.

### IBKR bracket format:
```json
{
  "orders": [
    {
      "cOID": "<client_order_id>",
      "conid": "<resolved conid>",
      "orderType": "LMT",
      "price": "<entry price>",
      "side": "BUY",
      "tif": "DAY",
      "quantity": "<from plan>"
    },
    {
      "parentId": "<client_order_id>",
      "conid": "<resolved conid>",
      "orderType": "LMT",
      "price": "<target price>",
      "side": "SELL",
      "tif": "GTC",
      "quantity": "<from plan>"
    },
    {
      "parentId": "<client_order_id>",
      "conid": "<resolved conid>",
      "orderType": "STP",
      "price": "<stop price>",
      "side": "SELL",
      "tif": "GTC",
      "quantity": "<from plan>"
    }
  ]
}
```

### Schwab bracket format:
```json
{
  "orderStrategyType": "TRIGGER",
  "session": "NORMAL",
  "duration": "DAY",
  "orderType": "LIMIT",
  "price": "<entry price>",
  "orderLegCollection": [{
    "instruction": "BUY",
    "quantity": "<from plan>",
    "instrument": {"symbol": "<ticker>", "assetType": "EQUITY"}
  }],
  "childOrderStrategies": [{
    "orderStrategyType": "OCO",
    "childOrderStrategies": [
      {
        "orderStrategyType": "SINGLE",
        "orderType": "LIMIT",
        "price": "<target price>",
        "duration": "GOOD_TILL_CANCEL",
        "session": "NORMAL",
        "orderLegCollection": [{
          "instruction": "SELL",
          "quantity": "<from plan>",
          "instrument": {"symbol": "<ticker>", "assetType": "EQUITY"}
        }]
      },
      {
        "orderStrategyType": "SINGLE",
        "orderType": "STOP",
        "stopPrice": "<stop price>",
        "duration": "GOOD_TILL_CANCEL",
        "session": "NORMAL",
        "orderLegCollection": [{
          "instruction": "SELL",
          "quantity": "<from plan>",
          "instrument": {"symbol": "<ticker>", "assetType": "EQUITY"}
        }]
      }
    ]
  }]
}
```

### Client order ID

Generate a unique order ID BEFORE submission and persist it locally.
- **Alpaca**: `client_order_id` field, format `srb-<plan_id>-<timestamp>`.
  Used for idempotent submission and reconciliation lookups.
- **IBKR**: `cOID` field, format `srb-<plan_id>-<timestamp>`, max 64 chars,
  unique per 24 hours.
- **Schwab**: No client-side order ID. Record the order ID from the
  `Location` header in the 201 response.

### Submission logging

Log the following BEFORE calling the broker:
- Timestamp of submission attempt
- Full order payload (redact sensitive account data)
- Client order ID (IBKR) or planned lookup strategy (Schwab)
- Plan ID and approval reference

## Step 3 — Confirm Fill and Protective Orders

After submission, the broker returns an order response. The entry order may
fill immediately (market order) or remain pending (limit/stop).

### 3a. Immediate response handling

**IBKR**: May return an `orderReplyMessage` requiring confirmation. If so,
respond with the `reply_id` to confirm. This is NOT an error — some order
types require explicit confirmation.

**Schwab**: Returns `201` with no body. Extract order ID from `Location`
header. Immediately GET the order to check status.

| Status | Action |
|--------|--------|
| `new` / `accepted` (Alpaca) | Waiting for fill. Set alert. |
| `PreSubmitted` / `Submitted` (IBKR) | Waiting for fill. Set alert. |
| `AWAITING_PARENT_ORDER` / `WORKING` (Schwab) | Waiting for fill. Set alert. |
| `filled` (Alpaca) / `Filled` (IBKR) / `FILLED` (Schwab) | Full fill. Proceed to Step 4. |
| `partially_filled` (Alpaca) / Partial fill | See partial fill handling below. |
| `rejected` (Alpaca) / `Rejected` (IBKR) / `REJECTED` (Schwab) | See `handle-order-error`. |

### 3b. Waiting for fill (limit and stop orders)

1. Poll order status at reasonable intervals (every 30-60 seconds).
2. After the entry window expires, if not filled:
   - Cancel the order via `cancel_order`
   - Confirm cancellation
   - Log as ENTRY_EXPIRED
3. Do NOT leave stale GTC orders active beyond the entry window.

### 3c. Fill confirmation

When the order reaches filled status:
- Record the actual fill price (may differ from limit price)
- Record the actual fill quantity
- Record fill timestamp and broker order ID
- Calculate actual slippage: `fill_price - planned_price`
- If slippage exceeds 1% of planned price, log a warning

### 3d. Verify protective orders

This is CRITICAL. After the entry fills, the bracket's child orders
(stop-loss and take-profit) should activate automatically.

- **Alpaca**: GET `/orders/{order_id}` — check `legs` array for child
  orders. Stop-loss and take-profit legs should show status `new` or
  `accepted`. Alpaca brackets auto-activate children on parent fill.
- **IBKR**: Query orders with parent order ID. Children should show
  status `PreSubmitted` or `Submitted`.
- **Schwab**: GET the order to see `childOrderStrategies` status.
  The OCO children should show `WORKING` or `ACCEPTED`.

Verify:
- Stop-loss order exists and is active
- Stop-loss price matches the plan
- Stop-loss quantity matches the filled quantity
- Take-profit order exists and is active
- Take-profit price matches the plan

**If protective orders are NOT confirmed within 60 seconds of fill:**
- ALERT IMMEDIATELY — unprotected position is the highest-priority risk
- Attempt to submit standalone stop-loss order
- If that also fails, escalate to human for manual action via broker UI
- See `handle-order-error` for the full unprotected-position procedure

## Step 4 — Handle Partial Fills

**CRITICAL: This is where the IBKR bracket partial fill bug can leave
positions unprotected. See broker-adapter.md GAP-B1 for full details.**

If the order is partially filled:

### IBKR partial fill procedure

```
ON partial_fill(filled_qty, remaining_qty):

  1. Immediately verify children:
     - Query broker for stop-loss child → is it ACTIVE for filled_qty?
     - Query broker for take-profit child → is it ACTIVE for filled_qty?

  2. If children are ACTIVE for filled_qty: SAFE
     - Log partial fill
     - Continue monitoring for remaining fills

  3. If children are MISSING or wrong quantity: EMERGENCY
     - Submit standalone stop-loss for filled_qty immediately
     - Submit standalone take-profit for filled_qty
     - Alert user: "Bracket children missing after partial fill"

  4. If remaining parent qty is cancelled (by timeout or user):
     - Re-verify children STILL exist after parent cancellation
     - IBKR BUG: Cancelling remaining parent may cancel ALL children
     - If children disappeared: submit emergency stop-loss NOW

  5. Decision on remaining quantity:
     - If filled ≥ 50% of planned: let remainder fill, keep monitoring
     - If filled < 50%: consider cancelling (position too small)
     - BUT: before cancelling, ensure children for filled portion are safe
```

### Schwab partial fill procedure

```
ON partial_fill(filled_qty, remaining_qty):

  1. Check if OCO children activated:
     - GET /trader/v1/accounts/{hash}/orders
     - Filter by parent order chain
     - Schwab OCO may NOT auto-adjust to partial quantity

  2. If children exist but for WRONG quantity (full qty, not filled qty):
     - Cancel existing children
     - Submit new stop-loss for filled_qty only
     - Submit new take-profit for filled_qty only

  3. If no children exist:
     - Submit standalone stop-loss for filled_qty
     - Submit standalone take-profit for filled_qty
```

### Defensive cron (both brokers, every 60 seconds during market hours)

```
For every OPEN position:
  1. Query broker for active stop-loss order
  2. If NO stop exists: CRITICAL ALERT + submit emergency stop
  3. If stop quantity ≠ position quantity: CRITICAL ALERT + adjust
```

## Step 5 — Post-Entry Logging

After successful entry, record:

```
entry_record:
  plan_id: from the trade plan
  client_order_id: the idempotency key (IBKR cOID or Schwab order ID)
  broker_order_id: from broker response
  symbol: ticker
  side: BUY
  planned_entry_price: from plan
  actual_fill_price: from broker
  slippage: difference
  planned_quantity: from plan
  filled_quantity: from broker
  fill_timestamp: from broker
  protective_orders:
    stop_loss:
      order_id: broker ID
      status: confirmed/missing
      price: stop price
      quantity: shares
    take_profit:
      order_id: broker ID
      status: confirmed/missing
      price: target price
      quantity: shares
  portfolio_heat_after: recalculated
  account_buying_power_after: from get_account
  submission_timestamp: when we called the broker
  confirmation_timestamp: when fill was confirmed
```

Hand off to `manage-position` for ongoing monitoring.

## What This Skill Does NOT Do

- Does NOT generate or approve trade plans (that's `draft-trade-plan`)
- Does NOT monitor positions after entry (that's `manage-position`)
- Does NOT handle complex error recovery (that's `handle-order-error`)
- Does NOT submit exit orders (that's `execute-exit`)
- Does NOT operate without human approval

## Pitfalls

- **Submitting twice**: If the broker call times out, do NOT resubmit with
  a new client order ID. First query the original ID to check if the order
  was received. See `handle-order-error`.
- **IBKR confirmation required**: Some orders trigger `orderReplyMessage`.
  This is normal — respond with the reply to confirm.
- **Schwab no-body response**: Order POST returns 201 with no JSON. Parse
  the `Location` header for the order ID.
- **Schwab bracket rejection**: If Schwab rejects the TRIGGER/OCO structure,
  fall back to plain entry + manage exits manually. Have this path ready.
- **Forgetting to verify stops**: A filled entry without confirmed
  protective orders is an EMERGENCY. Never assume the bracket worked.
- **Chasing**: If the price has moved past your entry and you missed it,
  do NOT adjust the order to a worse price. Re-evaluate with `evaluate-setup`.
- **Stale approval**: An approval from yesterday may not be valid today.
  Always check the `valid_until` timestamp.

## Verification

- Human approval exists and has not expired.
- Account has sufficient buying power (verified at submission time).
- Price drift is within `DQ_ENTRY_DRIFT_MAX_PCT`.
- No existing position or pending order in the same symbol.
- Market is open (or order is queued for open with appropriate TIF).
- Client order ID was generated and persisted before submission.
- Fill was confirmed with broker-provided order ID and fill price.
- Both protective orders (stop-loss and take-profit) are confirmed active.
- Entry record was logged with all fields populated.
