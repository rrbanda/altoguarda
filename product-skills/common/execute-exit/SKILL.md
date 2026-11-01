---
name: execute-exit
description: >
  Submit discretionary exits for open positions when the pre-authorized bracket
  orders are not the right exit path. Covers time stops, thesis-broken exits,
  earnings-proximity exits, regime-change exits, and partial profit-taking.
  Handles the OCO cancel-and-replace workflow via the broker. Requires human approval
  for exits not covered by the original trade plan.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Execution, Exit, Orders, Broker, Swing-Trading]
    related_skills: [manage-position, execute-entry, handle-order-error, draft-trade-plan]
---

# Execute Exit

**Per AGENTS.md rule #4: "Fail closed when quotes, permissions, execution
state, portfolio data, risk inputs or account identity are uncertain."**

**Bracket orders handle the standard stop-loss and take-profit exits
automatically. This skill is for DISCRETIONARY exits — situations where
the original bracket is no longer the best exit strategy.**

## When This Skill Is Invoked

| Exit reason | Approval needed? | Notes |
|-------------|-----------------|-------|
| Time stop expired | YES (unless pre-authorized in plan) | Position held past its setup-specific time stop (CONFIG.md `HOLD_*_TIME_STOP`) |
| Thesis broken | YES | Technical pattern failed, fundamentals changed |
| Earnings approaching | YES | Within `EARNINGS_BLACKOUT_DAYS` (CONFIG.md) |
| Regime change to RISK_OFF | YES | Market conditions deteriorated |
| Partial profit-taking | YES | Take partial at scaled target |
| Trail stop adjustment | NO (pre-authorized in plan) | Tightening stop to lock profit |
| Emergency / kill switch | NO (see emergency-procedures) | Capital preservation override |

## Step 1 — Determine Exit Type

### 1a. Full position exit

Sell the entire position. Cancel all existing bracket legs first.

### 1b. Partial exit (profit-taking)

Sell a portion. This is more complex because:
- The existing bracket order covers the FULL position.
- You must cancel the bracket and replace with new orders for the
  remaining position.
- The broker does not support reducing bracket quantity — you must cancel
  and recreate.

### 1c. Stop adjustment (trail)

Not a sell — just modifying the stop-loss price upward. This still
requires cancelling the old stop and submitting a new one.

## Step 2 — Pre-Exit Validation

### 2a. Position confirmation

Review positions (from context or `/api/portfolio/positions`):
- Confirm the position exists with expected quantity.
- Note the current market value and unrealized P&L.

### 2b. Current price check

Get the current quote (from context or momentum-mcp):
- Note the current bid/ask spread.
- For limit exits: set limit at or slightly below the bid for a
  reasonable fill. Do NOT set limit at the ask for sells.
- For market exits: understand you'll get the bid (or worse in
  fast markets).

### 2c. Market session check

Check market status (via system health or Finviz MCP):
- Standard sells work in regular hours.
- Extended hours sells: possible via the broker with `extended_hours: true`
  but only for LIMIT orders (not market or stop).
- Note: if you cancel a bracket to replace with a manual sell and
  the market is closed, the position is UNPROTECTED until new
  orders are submitted at open.

### 2d. Review existing orders

Call `get_orders` with `status=open` filtered by symbol:
- Identify the bracket's child orders (stop-loss, take-profit).
- Note their order IDs for cancellation.
- Verify you're not about to cancel orders while a fill is in progress.

## Step 3 — Cancel Existing Bracket Orders

Before submitting the exit, cancel the existing protective orders to
avoid conflicts. ORDER MATTERS — and the procedure differs by broker.

### For full exit (Alpaca — V1 paper default):

1. Cancel the parent bracket order via `cancelOrder(orderId)`.
   Alpaca automatically cancels all linked child legs (stop + target).
2. Confirm cancellation by querying `getOrder(orderId)` — status should
   be `canceled`.
3. Present the exit plan for the human to execute through the dashboard.
4. Verify the sell fills and no orphan orders remain.

**Note:** Alpaca brackets link parent and children. Cancelling the
unfilled parent cancels children. If the parent already filled, cancel
children individually by their order IDs.

### For full exit (IBKR):

1. Cancel the take-profit order via `cancel_order_by_id`.
2. Cancel the stop-loss order via `cancel_order_by_id`.
3. Confirm both cancellations by querying their status.
4. ONLY then submit the exit sell.

### For full exit (Schwab — THE RESTING ORDER TRAP):

**Schwab resting orders RESERVE shares. `longQuantity` lies to you.
You MUST follow this exact procedure or the exit will be REJECTED.**

```
1. GET /trader/v1/accounts/{hash}/orders?status=ACTIVE
2. Find ALL resting sell orders for this symbol (stop + take-profit)
3. Cancel each one: DELETE /trader/v1/accounts/{hash}/orders/{id}
4. Wait for 200 confirmation on EACH cancel
5. Wait 2 seconds for Schwab internal settlement
6. Re-read the position: GET /trader/v1/accounts/{hash}
7. Verify shares are now available (not reserved)
8. THEN submit the exit sell order
9. If sell rejected with "insufficient shares":
   - Wait 5 seconds, re-read position, retry ONCE
   - If still rejected: CRITICAL alert to human
```

**NEVER skip steps 1-7 on Schwab. NEVER submit a sell without first
cancelling all resting orders for that symbol.**

**DANGER WINDOW**: Between cancelling the stop-loss and the exit sell
filling, the position is unprotected. Minimize this window.

### For partial exit:

1. Cancel BOTH bracket legs (they cover the full position).
2. Submit the partial sell order.
3. After the partial sell fills, submit NEW protective orders for
   the remaining shares:
   ```
   {
     "symbol": "<symbol>",
     "side": "sell",
     "type": "stop",
     "stop_price": "<adjusted stop price>",
     "qty": "<remaining shares>",
     "time_in_force": "gtc"
   }
   ```
4. Optionally submit a new take-profit limit order for the remaining shares.

### For stop adjustment:

1. Cancel the OLD stop-loss order.
2. Submit the NEW stop-loss order with the tighter price:
   ```
   {
     "symbol": "<symbol>",
     "side": "sell",
     "type": "stop",
     "stop_price": "<new higher stop>",
     "qty": "<position quantity>",
     "time_in_force": "gtc"
   }
   ```
3. Confirm the new stop is accepted.
4. The take-profit order remains unchanged.

## Step 4 — Submit the Exit Order

### Market sell (fastest exit)

```
{
  "symbol": "<symbol>",
  "side": "sell",
  "type": "market",
  "qty": "<shares to sell>",
  "time_in_force": "day"
}
```

Use for: emergency exits, thesis-broken exits where speed matters more
than price. Only during regular market hours.

### Limit sell (controlled exit)

```
{
  "symbol": "<symbol>",
  "side": "sell",
  "type": "limit",
  "limit_price": "<target sell price>",
  "qty": "<shares to sell>",
  "time_in_force": "day"
}
```

Use for: partial profit-taking at targets, earnings exits where you want
a specific minimum price. Works in extended hours with `extended_hours: true`.

### Stop-limit sell (protective with price floor)

```
{
  "symbol": "<symbol>",
  "side": "sell",
  "type": "stop_limit",
  "stop_price": "<trigger price>",
  "limit_price": "<minimum fill price>",
  "qty": "<shares to sell>",
  "time_in_force": "gtc"
}
```

Use for: replacing a stop-market with a stop-limit when you want to
avoid selling into a gap far below your stop.

## Step 5 — Confirm Fill and Record Exit

After the sell order fills:

1. Call `get_order_by_id` to get fill details.
2. Record the exit:

```
exit_record:
  plan_id: from original trade plan
  exit_type: TIME_STOP | THESIS_BROKEN | EARNINGS_EXIT | REGIME_EXIT |
             PARTIAL_PROFIT | TRAIL_STOP_HIT | EMERGENCY
  exit_order_id: broker order ID
  symbol: ticker
  side: SELL
  quantity_sold: shares
  remaining_quantity: shares still held (0 for full exit)
  planned_exit_price: what we aimed for
  actual_fill_price: what we got
  exit_slippage: difference
  exit_timestamp: fill time
  holding_period_days: from entry to exit
  trade_result:
    entry_price: from entry record
    exit_price: actual fill
    gross_pnl: (exit - entry) × shares
    r_multiple: gross_pnl / planned_risk
  approval_reference: who approved and when
  new_protective_orders: if partial exit, the new stop/target orders
```

3. If partial exit: verify new protective orders are active for remaining shares.
4. If full exit: verify no orphaned orders remain for this symbol.
5. Update portfolio heat calculation.
6. Hand off to `trade-journal` for post-trade analysis.

## Exit Reason Decision Trees

### Time stop
- Position held past its setup-specific time stop (CONFIG.md `HOLD_*_TIME_STOP`).
- If profitable: consider trailing stop instead of immediate exit.
- If flat or slightly losing: exit at market. The setup has failed to perform.
- Request approval: "Position XYZ held for N days. Currently at +/-X%.
  Time stop triggered. Recommend [EXIT / TRAIL]."

### Thesis broken
- The technical pattern that justified entry has failed.
- Examples: broke below the VCP pivot, MA crossover reversed, volume dried up.
- This is usually a market sell — get out cleanly.
- Request approval: "XYZ thesis broken. [Specific reason]. Currently at
  $X (loss of Y%). Recommend immediate market exit."

### Earnings approaching
- Position entered without planning to hold through earnings.
- Within `EARNINGS_BLACKOUT_DAYS` (CONFIG.md).
- Exit BEFORE the earnings report, not during.
- Request approval: "XYZ reports earnings on [date], [N] days away.
  Currently at +/-X%. Recommend exit before earnings."

### Regime change
- `assess-market-regime` returns RISK_OFF.
- Reduce exposure systematically — don't panic sell everything at once.
- Priority: exit losing positions first, then flat, then reduce winners.
- Request approval: "Market regime changed to RISK_OFF. Portfolio has N
  positions. Recommend reducing to M positions, starting with losers."

## Pitfalls

- **Unprotected gap**: Cancelling the bracket before market close and not
  having new orders in place leaves the position naked overnight. Never
  cancel protective orders after 3:45 PM ET unless immediately replacing.
- **Partial exit math**: If you sell 20 of 50 shares, the new stop must
  cover exactly 30 shares. Double-check the arithmetic.
- **Limit too aggressive**: Setting a sell limit well above current price
  for a "discretionary" exit may never fill. Use realistic prices.
- **Extended hours limits**: Only limit orders work in extended hours.
  Market and stop orders will be rejected.

## Verification

- Human approval was obtained (or exit type was pre-authorized).
- Existing bracket orders were cancelled before exit submission.
- Exit order fill was confirmed with broker-provided fill price.
- For partial exits: new protective orders confirmed for remaining shares.
- For full exits: no orphaned orders remain for the symbol.
- Exit record logged with actual P&L and R-multiple.
- Portfolio heat recalculated after exit.
