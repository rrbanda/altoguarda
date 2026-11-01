---
name: end-of-day-review
description: >
  Structured post-close review: reconcile broker, verify protective orders,
  check after-hours earnings, log daily P&L, review the day's trades,
  prepare for tomorrow. Runs every trading day after market close.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Review, Daily, Portfolio, Swing-Trading]
    related_skills: [reconcile-broker, manage-position, watchlist-alerts, morning-briefing, trade-journal]
    blueprint:
      schedule: "15 20 * * 1-5"
      deliver: origin
      prompt: "Run end-of-day review for today's trading session."
---

# End-of-Day Review

**Run every trading day at approximately 4:15 PM ET (15 minutes after
the regular session close). This is the daily housekeeping process.**

## Section 1 — Broker Reconciliation

Run `reconcile-broker` with trigger = END_OF_DAY.

This is the most important step. Everything else depends on accurate state.

If reconciliation returns MISMATCH_CRITICAL:
- Escalate to human immediately.
- Skip the rest of the review until the mismatch is resolved.
- Document the mismatch in today's notes.

If reconciliation returns CLEAN or MISMATCH_MINOR, proceed.

## Section 2 — Position Review

For each open position, collect via the web app API:

### 2a. Price and P&L snapshot

Call `get_positions` to get:
- Current market value, unrealized P&L, unrealized P&L percentage.
- Change from prior close.

For each position, calculate:
- Days held (from entry date).
- Current R-multiple: unrealized_pnl / planned_risk_per_share / shares.
- Distance to stop: (current_price - stop_price) / current_price.
- Distance to target: (target_price - current_price) / current_price.

### 2b. Protective order verification

For EVERY open position:
1. Confirm a stop-loss order is active (via `get_orders` with status=open).
2. Confirm the stop price is correct per the trade plan.
3. Confirm the quantity matches the position size.
4. Note the take-profit status.

**If ANY position lacks a confirmed stop-loss, this is an EMERGENCY.**
See `handle-order-error` Scenario 4. This takes priority over everything.

### 2c. Trail stop evaluation

For positions that qualify for trail stop adjustment (profitable and past
initial holding period):
- Calculate the new trail stop per `manage-position` rules.
- If the trail stop should be raised, note it for tomorrow's action.
- Do NOT adjust stops after hours — The broker may not process them as
  expected. Queue for market open.

### 2d. Time stop check

For positions approaching or past their setup-specific time stop
(`HOLD_PULLBACK_TIME_STOP`, `HOLD_VCP_TIME_STOP`, etc. — see CONFIG.md):
- Flag for review. Recommend exit or extension with justification.

## Section 3 — Today's Trades Review

### 3a. Entries today

For each position opened today:
- Entry price vs planned price (slippage check).
- Protective orders confirmed.
- Initial R calculation.

### 3b. Exits today

For each position closed today:
- Exit price vs planned exit price.
- Actual R-multiple achieved.
- Classify: GOOD_WIN, LUCKY_WIN, GOOD_LOSS, BAD_LOSS, BREAKEVEN
  (per `trade-journal` categories).
- Brief note on what happened.

### 3c. Orders that didn't fill

For entry orders that expired or were cancelled:
- Why didn't they fill? (price never reached, cancelled by user,
  entry window expired)
- Was the plan still valid? Should it go back on the watchlist?

## Section 4 — After-Hours Earnings Check

Critical for swing traders: earnings released after 4 PM can gap the
stock at tomorrow's open.

### 4a. Check held positions

For each open position:
- Call `get_earnings_calendar` or similar (via momentum-mcp or Equibles)
  to check if earnings were reported today after close.
- If earnings were reported: check the reaction in after-hours trading
  via `get_stock_latest_quote` (extended hours quotes).
- If the stock is moving significantly against the position after hours,
  ALERT the human. The stop-loss won't protect during extended hours
  (unless you have an active extended-hours stop-limit).

### 4b. Check tomorrow's pre-market earnings

For positions where earnings are scheduled for tomorrow pre-market:
- ALERT: the position will face earnings before the regular session.
- This should have been flagged by `manage-position` and `analyze-catalysts`.
- Recommend: exit at market open if the plan was to avoid earnings, or
  hold if the plan explicitly includes an earnings hold strategy.

### 4c. Watchlist earnings

Check if any watchlist symbols reported earnings today:
- Update the watchlist entry with the earnings result.
- If the reaction is positive (gap up, volume surge), this may become
  a PEAD setup for tomorrow's scan.
- If the reaction is negative, the setup may be dead. Mark for review.

## Section 5 — Daily P&L Log

Calculate and log:

```
daily_pnl:
  date: today
  
  portfolio:
    starting_equity: from morning
    ending_equity: from broker
    daily_change: dollar and percentage
    
  realized_pnl:
    total: sum of closed trades today
    trades: count
    winners: count
    losers: count
    
  unrealized_pnl:
    total: sum across open positions
    best_position: symbol and unrealized %
    worst_position: symbol and unrealized %
    
  portfolio_heat:
    current: total risk as % of equity
    regime: current market regime
    regime_limit: max heat for current regime
    
  benchmark:
    spy_daily_change: S&P 500 daily %
    relative_performance: portfolio daily % - SPY daily %
    
  positions:
    count: number of open positions
    new_today: entries made today
    closed_today: exits made today
```

## Section 6 — Carryover Notes

Items that need attention tomorrow:

### Auto-generated carryover items:
- Positions nearing time stop.
- Trail stops that need adjustment at open.
- Watchlist entries approaching buy zones.
- Earnings reports due tomorrow (pre-market or post-close for held positions).
- GTC orders that have been open too long.
- Minor reconciliation mismatches to investigate.

### Manual carryover notes:
- Observations about market behavior today.
- Sector rotation signals.
- Unusual market breadth readings.
- Anything the human wants to remember for tomorrow.

Format:
```
carryover_notes:
  date: today
  priority_items:
    - HIGH: "AAPL trail stop needs adjustment at open (new stop: $198)"
    - HIGH: "MSFT reports earnings tomorrow pre-market — review hold decision"
    - MEDIUM: "Watch XYZ for VCP breakout — volume drying up nicely"
  observations:
    - "Breadth was narrow today — only 5 stocks drove SPY gains"
    - "Semiconductors showing relative weakness, monitor SMH"
```

Persist to Hermes memory as `daily_notes:<date>` for the morning briefing
to pick up.

## Section 7 — Next-Day Preparation

### 7a. Market calendar check

Call `market-calendar` to check tomorrow:
- Is the market open? (holidays, early close)
- Any FOMC announcement?
- Options expiration?
- Economic data releases?

### 7b. Scan preparation

Based on today's market action:
- Which scan strategies are most relevant for tomorrow?
- Any sectors showing momentum that should be prioritized?
- Has the regime changed? (If so, adjust scan parameters.)

### 7c. Settlement check

- Any sales from today that create T+1 settlement restrictions tomorrow?
- Buying power impact for tomorrow's trading.

## Output Format

```
eod_review:
  date: today
  market_status:
    spy_close: price and daily %
    qqq_close: price and daily %
    vix_close: level
    regime: current
    
  reconciliation: CLEAN | MISMATCH_MINOR | MISMATCH_CRITICAL
  
  positions: (summary table)
  protective_orders: ALL_CONFIRMED | MISSING_STOPS (emergency)
  
  daily_pnl: (from Section 5)
  
  trades_today:
    entries: count and details
    exits: count and details
    
  earnings_alert: any after-hours or tomorrow pre-market events
  
  carryover: (from Section 6)
  
  tomorrow:
    market_open: yes/no
    calendar_events: list
    scan_priority: recommended strategies
```

## Persistence / Writeback

After producing the EOD review, persist it to the web dashboard.

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/briefings`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "type": "EOD",
  "targetDate": "YYYY-MM-DD",
  "regime": "current regime",
  "summary": "One-sentence summary of the day",
  "sections": [
    {"title": "Protective Orders", "content": "stop verification", "status": "OK | CRITICAL"},
    {"title": "Daily P&L", "content": "P&L breakdown", "status": "OK"},
    {"title": "After-Hours Earnings", "content": "earnings impact", "status": "OK | WARNING"},
    {"title": "Reconciliation", "content": "any issues", "status": "OK | WARNING | CRITICAL"},
    {"title": "Tomorrow Prep", "content": "carryover notes", "status": "OK"}
  ],
  "actionItems": ["item 1", "item 2"]
}
```

If any protective order is MISSING or reconciliation has a critical mismatch,
also create a CRITICAL alert:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
```json
{
  "severity": "CRITICAL",
  "category": "RISK",
  "title": "Missing Stop: SYMBOL",
  "message": "Position SYMBOL has no confirmed stop-loss order",
  "symbol": "TICKER"
}
```

## Verification

- Broker reconciliation completed successfully.
- Every open position has a confirmed stop-loss order.
- After-hours earnings checked for all held positions.
- Daily P&L logged with realized and unrealized breakdown.
- Carryover notes persisted for tomorrow's morning briefing.
- Next-day calendar checked (holiday, FOMC, etc.).
- **EOD review was POSTed to `/api/briefings` with type EOD.**
- **Critical conditions (missing stops, reconciliation issues) were POSTed to `/api/alerts`.**
