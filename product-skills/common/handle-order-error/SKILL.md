---
name: handle-order-error
description: >
  Recover from every order lifecycle failure: rejections, timeouts, UNKNOWN
  states, partial fills, missing protective orders, bracket leg failures,
  trading halts, and price gaps. Every scenario has a specific, deterministic
  recovery procedure. Uses trading state for broker state queries. Never blindly
  resubmits — always reconcile first.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Error-Handling, Recovery, Orders, Broker, Swing-Trading]
    related_skills: [execute-entry, execute-exit, reconcile-broker, emergency-procedures]
---

# Handle Order Error

**Per AGENTS.md rule #5: "Reconcile before retry. Never blindly resubmit
an order on timeout; retrieve broker state using durable correlation/
idempotency identifiers."**

**Core principle: a timeout is NOT a rejection. An UNKNOWN state is NOT
a failure. Always query broker state before deciding next action.**

## Error Scenarios and Recovery Procedures

### Scenario 1 — Order Rejected

The broker explicitly rejected the order (status = `rejected`).

**Common rejection reasons and fixes:**

| Rejection reason | Recovery |
|------------------|----------|
| Insufficient buying power | Check account data (`/api/portfolio/account`) for current buying power. If funds are tied up in unsettled trades (T+1), wait. If genuinely insufficient, reduce position size and re-plan. |
| Market closed | Queue for next open with appropriate TIF, or wait and resubmit during regular hours. Alpaca: check `GET /v2/clock`. |
| Invalid symbol | Verify the symbol is still active and tradeable via `/api/instruments/{symbol}`. May have been delisted, halted, or undergone a symbol change. |
| Invalid order parameters | Review the order payload against the broker's constraints. Alpaca: bracket requires `order_class: "bracket"`, `take_profit.limit_price` and `stop_loss.stop_price`. IBKR: bracket requires `cOID`/`parentId` linking. |
| Account restricted | Check account status via `/api/portfolio/account`. Trading may be restricted due to PDT, compliance hold, or funding issue. Escalate to human. |
| Duplicate client_order_id | The order was already submitted. Query by client_order_id to find the existing order. Do NOT submit with a new ID. Alpaca: `GET /v2/orders?client_order_id=<id>`. |

**Procedure:**
1. Log the rejection with the broker's reason code and full order details.
2. Determine if the rejection is fixable (parameter error, timing) or
   blocking (account issue, symbol problem).
3. If fixable: correct the issue, generate a NEW client_order_id, resubmit.
4. If blocking: escalate to human with the rejection details.
5. The original trade plan may need re-evaluation if market conditions
   changed during the error handling.

### Scenario 2 — Submission Timeout (UNKNOWN State)

The broker API call timed out or returned a network error. You do NOT know
if the order was received.

**This is the most dangerous scenario. An uncontrolled retry can create
duplicate orders.**

**Procedure:**
1. Mark the order state as UNKNOWN locally.
2. Wait 5-10 seconds for the broker to process.
3. Query the order status (`/api/orders/{id}`) using the original
   client_order_id that was generated before submission.
4. Evaluate the response:

| Query result | Action |
|--------------|--------|
| Order found, status `new`/`accepted` | The order was received. Resume normal flow. |
| Order found, status `filled` | The order was received AND filled. Verify protective orders immediately. |
| Order found, status `rejected` | The order was received and rejected. Handle as Scenario 1. |
| Order NOT found (404) | The order was likely NOT received. Safe to resubmit with the SAME client_order_id (idempotent). |
| Query also times out | Wait 30 seconds, retry the query. If 3 query attempts fail, escalate to human — do NOT submit blindly. |

5. If the order exists but you're unsure of its state, call `get_orders`
   with `status=all` and filter by symbol to see all recent orders.
6. NEVER submit with a new client_order_id until you've confirmed the
   original was NOT received.

### Scenario 3 — Partial Fill

The order partially filled and then stopped (e.g., only 25 of 41 shares).

**Procedure:**
1. Check the current order status via `get_order_by_id`:
   - If `partially_filled` and still open: the remainder is still working.
     Decide whether to wait or cancel the unfilled portion.
   - If `partially_filled` and `cancelled`/`expired`: only partial quantity
     was obtained. The bracket's child orders should auto-adjust.

2. Verify protective orders:
   - Call `get_orders` with the parent order ID (nested=true).
   - Confirm stop-loss quantity matches the FILLED quantity, not the
     original planned quantity.
   - If The broker auto-adjusted: good, verify the numbers.
   - If NOT adjusted: this is an EMERGENCY. Submit a standalone stop-loss
     for the filled quantity immediately.

3. Evaluate the partial position:
   - If filled >= `MIN_SHARES` (CONFIG.md): keep the position, manage normally.
   - If filled < `MIN_SHARES`: the position may be too small. Consider
     closing at market if the management overhead isn't worth it.

4. Update the trade journal with the actual filled quantity and adjusted
   risk calculations.

### Scenario 4 — Unprotected Position (Missing Stop-Loss)

A fill occurred but the stop-loss order is missing, not confirmed, or
rejected. THIS IS THE HIGHEST PRIORITY ERROR.

**Procedure:**
1. IMMEDIATELY attempt to submit a standalone stop-loss order:
   ```
   {
     "symbol": "<symbol>",
     "side": "sell",
     "type": "stop",
     "stop_price": "<planned stop from trade plan>",
     "qty": "<filled quantity>",
     "time_in_force": "gtc"
   }
   ```
2. If the stop submission succeeds: crisis averted. Log the incident.
3. If the stop submission ALSO fails:
   - ALERT HUMAN IMMEDIATELY with: symbol, quantity, current price,
     planned stop price, and the instruction to place a manual stop
     via the broker's web UI.
   - Block ALL new entries until the protective order is confirmed.
   - This is an `emergency-procedures` situation.
4. Investigate WHY the bracket's stop-loss failed (API error, bracket
   not supported for this symbol, bracket cancelled by another order).

### Scenario 5 — Bracket Leg Cancelled

One leg of the bracket was cancelled (e.g., take-profit cancelled but
stop-loss remains, or vice versa).

**Procedure:**
1. Determine which leg was cancelled and why.
2. If the stop-loss was cancelled:
   - This is Scenario 4 (unprotected position). Handle immediately.
3. If the take-profit was cancelled:
   - The position is still protected by the stop-loss.
   - Decide: resubmit the take-profit as a standalone limit order, or
     manage the exit manually via `manage-position`.
4. If BOTH legs were cancelled (e.g., the parent order was cancelled):
   - If the entry was also cancelled: no position exists. Clean.
   - If the entry filled but legs cancelled: Scenario 4. Emergency.

### Scenario 6 — Trading Halt on Held Stock

The stock was halted during market hours while you have an open position.

**Procedure:**
1. Your stop-loss order is pending but CANNOT execute during the halt.
2. You have NO control during the halt. Accept this.
3. Monitor for halt lift:
   - Call `get_stock_latest_quote` periodically to see if quotes resume.
   - Check news via `fetch_ticker_news` (momentum-mcp) for halt reason.
4. When the halt lifts:
   - The stock may open significantly higher or lower than the halt price.
   - Your stop-loss should trigger if the reopen price is at or below the
     stop level. But the fill price may be far from the stop.
   - Call `get_orders` and `get_positions` to verify current state.
5. Common halt reasons and implications:
   - LULD (Limit Up/Limit Down): Usually 5-minute pause. Minor.
   - News pending (T1): Could be significant. Prepare for gap.
   - Regulatory (T2): Serious. Could be extended. Prepare for worst case.
6. After halt lifts: run `reconcile-broker` to ensure all states are accurate.

### Scenario 7 — Price Gap Through Stop

The stock gapped below your stop at market open (or after a halt).

**Procedure:**
1. The stop order should have triggered at the gap-open price (which is
   below your stop level). The fill will be at or near the open price,
   NOT at your stop price.
2. Verify the stop filled by checking `get_orders`.
3. Record the ACTUAL fill price, not the planned stop price, in the
   trade journal.
4. Calculate the actual loss: it will be larger than planned.
   - Planned loss: entry - stop × shares
   - Actual loss: entry - actual_fill × shares
5. Update portfolio heat calculations with the real loss.
6. Do NOT attempt to re-enter the same stock immediately. The gap
   indicates a fundamental change. Wait and re-evaluate.

### Scenario 8 — Cancel/Replace Race Condition

You requested to cancel or modify an order, but a fill arrived while the
cancel was pending.

**Procedure:**
1. Check the final order state via `get_order_by_id`.
2. If the order filled before cancel processed:
   - The fill stands. Cancel request is moot.
   - Ensure protective orders are in place for the filled position.
3. If the order was cancelled but a partial fill occurred:
   - You have a partial position. Handle as Scenario 3.
4. If the cancel succeeded and no fill occurred:
   - Order is cleanly cancelled. No position.
5. NEVER assume a cancel succeeded without checking the final state.

### Scenario 9 — Broker API Unavailable

The broker API is completely unreachable (network outage, maintenance).

**Procedure:**
1. Do NOT panic-trade through the broker's web UI unless there is an
   emergency on an open position.
2. Log the outage start time.
3. Retry API connectivity every 60 seconds.
4. When connectivity returns:
   - Run `reconcile-broker` BEFORE doing anything else.
   - Verify all open positions and their protective orders.
   - Check if any orders filled or were cancelled during the outage.
5. Block all new entries until reconciliation is complete.

## General Recovery Principles

1. **Reconcile before retry**: Always query broker state before resubmitting.
2. **Idempotency keys**: Use client_order_id for safe retries.
3. **Protect first**: If you have shares, get a stop-loss in place before
   doing anything else.
4. **Log everything**: Every error, every recovery action, every state query.
5. **Escalate early**: If 2 recovery attempts fail, escalate to human.
   Don't loop indefinitely.
6. **Block new exposure**: During error recovery, no new entries until the
   situation is resolved.

## Output Format

```
error_record:
  timestamp: when the error occurred
  error_type: REJECTED | TIMEOUT | PARTIAL_FILL | UNPROTECTED |
              BRACKET_FAILURE | HALT | GAP | CANCEL_RACE | API_DOWN
  affected_order:
    client_order_id: idempotency key
    broker_order_id: if known
    symbol: ticker
    planned_action: BUY | SELL | MODIFY | CANCEL
  broker_state_after_query:
    order_status: what the broker shows
    position_quantity: shares held
    protective_orders: confirmed/missing
  recovery_action_taken: description
  recovery_result: RESOLVED | ESCALATED | PENDING
  escalation_details: if escalated, what human needs to do
  new_entries_blocked: true/false
```

## Verification

- No order was resubmitted without first querying broker state.
- Client order ID was used for all resubmission attempts.
- Unprotected positions triggered immediate stop-loss submission.
- All error scenarios were logged with broker state snapshots.
- New entries were blocked during active error recovery.
- Human was escalated after 2 failed recovery attempts.
