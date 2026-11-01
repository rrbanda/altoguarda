---
name: manage-position
description: >
  Monitor and manage open swing-trade positions. Covers trailing stop
  adjustment, partial profit-taking, earnings proximity handling, re-entry
  after stop-out, and discretionary early exits. Uses trading state for
  position/order state and momentum-mcp for technicals. Every modification
  to stop, target, or size on a live position requires fresh approval.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Position-Management, Stops, Exits, Swing-Trading]
    related_skills: [draft-trade-plan, risk-sizing, assess-market-regime, explain-performance, execute-exit, handle-order-error, reconcile-broker, corporate-action-handler, tax-tracking]
---

# Manage Position

**Trailing stop triggers, partial profit levels, and re-entry wait times are
in `references/CONFIG.md`. Read that file for current values.**

Once a trade is filled, the work shifts from entry analysis to position
management. The goal: let winners run, cut losers quickly, and never let
a winning trade turn into a big loser.

## Step 1 — Confirm Fill and Protection

Immediately after entry fill:

1. Check orders and positions (from context or web app API) to confirm:
   - The fill quantity matches the planned quantity
   - The fill price is within acceptable slippage of the limit price
   - The position appears in the portfolio
2. Verify protective orders are in place:
   - Stop-loss order is active and confirmed by broker
   - Take-profit order is active (if using bracket)
3. If protective orders are NOT confirmed within 60 seconds of fill:
   - **ALERT IMMEDIATELY** — an unprotected position is the highest-priority risk
   - Attempt to submit the stop-loss order
   - If stop submission fails, escalate to human for manual action

### Partial fill handling

If only a partial fill occurs:
- Adjust stop and target quantities to match the FILLED quantity
- Do not leave protective orders for more shares than you own
- Decide: wait for remainder to fill, or cancel the unfilled portion
- If the partial position is < 50% of planned, consider cancelling —
  the position may be too small to manage effectively

## Step 2 — Daily Position Review

For each open position, run this checklist every trading day:

### Price action check

Call `get_stock_latest_quote` (momentum-mcp) and `analyze_technicals` (momentum-mcp).

| Question | Action |
|----------|--------|
| Is price above entry? | Note unrealized P&L. Calculate current R-multiple: (current - entry) / (entry - original stop). |
| Is price approaching the stop? | Be prepared for stop to trigger. Do NOT move the stop further away. |
| Is price approaching the target? | Consider partial profit-taking if the trade plan allows it. |
| Has the stock made a new swing high since entry? | Candidate for trailing stop adjustment (see Step 3). |

### Volume and momentum check

- Is the stock advancing on increasing volume? Healthy — hold.
- Is the stock advancing on declining volume? Momentum fading — watch closely.
- Is the stock declining on heavy volume? Institutional selling — consider
  early exit even if stop isn't hit.
- Has RSI crossed above 70? Getting extended — tighten stop or take partial profits.

### Setup thesis check

Revisit the original thesis from the trade plan:
- Is the thesis still intact? (Trend structure, support levels, catalysts)
- Has anything changed that invalidates the original reasoning?
- Has the broader market regime changed?

If the thesis is broken but the stop hasn't been hit, CONSIDER EXITING EARLY.
Don't wait for a stop that was placed for a pattern that no longer exists.

## Step 3 — Trailing Stop Adjustment

The purpose of a trailing stop is to lock in profits as the trade moves in
your favor. NEVER trail a stop so tight that normal volatility shakes you out.

### When to trail

Only trail AFTER the position is profitable by at least 1R (the initial
risk amount). Before 1R, keep the original stop — the trade needs room to work.

### Trailing methods

#### Method A: Alpaca Native Trailing Stop (preferred for automation)

Submit a `TRAILING_STOP` order directly to Alpaca. The broker tracks the
high water mark (HWM) automatically and adjusts the stop in real time.

```json
{
  "symbol": "AAPL",
  "side": "sell",
  "type": "trailing_stop",
  "qty": 50,
  "time_in_force": "gtc",
  "trail_percent": "3.0"
}
```

Use this via `POST /api/orders` with `orderType: "TRAILING_STOP"` and either:
- `trailPrice`: dollar offset from HWM (e.g., $6.15 below HWM)
- `trailPercent`: percentage offset from HWM (e.g., 3% below HWM)

The broker continuously updates `stop_price` as HWM moves up. The order
entity returned by `GET /api/orders` includes `hwm` (current high water
mark) and the derived `stop_price`. You can update the trail distance by
calling `PATCH /api/orders/{id}` with a new `trail` value.

**When to use native trailing:** After the position reaches 1R profit and
you want hands-off trailing. Set `trailPercent` to 1.5–3× the stock's
daily ATR percentage so normal volatility doesn't trigger the stop.

**Limitation:** Alpaca trailing stops only trigger during regular market
hours and only work with `day` or `gtc` TIF.

#### Method B: Swing-Low Trail (manual, recommended for precision)

Move the stop to just below the most recent swing low on the daily chart.

```
Day 1: Entry $52, Stop $49 (initial)
Day 4: Stock rallies to $56, pulls back to $54.50, resumes up
Day 4: New swing low at $54.50 → trail stop to $54.00
Day 8: Stock hits $60, pulls back to $58, holds
Day 8: New swing low at $58 → trail stop to $57.50
```

This lets the stock breathe within its natural rhythm while progressively
locking in gains. The stop only moves UP, never down. Use `replaceOrder`
to update the stop price.

#### Method C: Moving Average Trail

Use the 10-day EMA or 21-day EMA as a trailing reference:
- Trail the stop to 1 ATR below the 10 EMA for momentum trades
- Trail to 1 ATR below the 21 EMA for slower-moving swing trades

Call `analyze_technicals` to get current EMA values and ATR.

#### Method D: Breakeven Stop

After the position reaches 1R profit, move the stop to breakeven (entry price).
This ensures you can't lose money on the trade, but it's tighter than swing-low
trailing and may get stopped out on normal volatility.

Use breakeven stops when:
- Market regime has deteriorated since entry
- You're approaching maximum holding period
- You've taken partial profits and want to protect the remainder

### Transitioning stop methods

When upgrading from INITIAL stop to TRAILING:
1. Cancel the existing static stop-loss order
2. Submit a new `TRAILING_STOP` order with appropriate trail distance
3. Verify the new trailing stop is active before confirming the old is gone
4. Update the position record: `stopMethod: "TRAILING"`

### Stop trail rules

- **Only move stops UP, never down.** Once trailed, the new stop is permanent.
- **Don't trail too tight.** A stop at 1% below current price on a stock with
  2% daily ATR will get triggered by random noise. Stop should be at least
  1-1.5× ATR below current price.
- **Trail at end of day, not intraday.** Intraday wicks should not trigger
  stop adjustments. Use the daily close and swing structure.
- **Approval required.** Any stop modification on a live position requires
  human approval before the order is changed with the broker.

## Step 4 — Scaling In (Adding to a Winning Position)

Scaling in (pyramiding) means adding shares to a position that is already
profitable. This is a legitimate technique when done correctly — it lets
you press your winners. But done wrong, it compounds losses.

### When scaling in is allowed

ALL of these must be true:
- The position is profitable by at least 1R (the initial risk amount).
- The stock is consolidating at a higher level or pulling back to support
  within the uptrend (not extended).
- The add creates a NEW valid setup (not just "it went up, buy more").
- The regime is RISK_ON or MODERATE (no adds in CAUTIOUS).
- The total position (original + add) stays within `POSITION_MAX_PCT_ABSOLUTE`
  concentration limit.
- Portfolio heat after the add stays within the regime heat limit.
- Maximum 2 adds to any position (`SCALE_IN_MAX_ADDS` from CONFIG.md).

### When scaling in is NOT allowed

- Position is at a loss (averaging down is NEVER allowed in swing trading).
- Stock is extended (RSI > 70, > 8% above 21 EMA).
- Regime is CAUTIOUS or OFF.
- Already at maximum add count.
- Portfolio heat would exceed the regime limit.

### How to size the add

The add is sized independently from the original position:

1. Define the add's entry and stop level (based on the new consolidation).
2. Calculate risk per share for the ADD: `add_entry - add_stop`.
3. Size the add using `risk-sizing` with the current risk percentage.
4. The add's stop is typically higher than the original entry stop
   (because the stock has moved up and the add uses a higher support).

### How to manage stops after adding

**Option A: Independent stops (recommended)**
- The original position keeps its trailing stop.
- The add gets its own stop at the add's support level.
- This means you could be stopped out of the add while keeping the original.

**Option B: Blended stop**
- Calculate a single stop for the combined position.
- Risk: if the stop is hit, you lose on the full position.
- The blended stop must ensure total loss ≤ your maximum acceptable risk.

### Scaling-in example

```
Original: 50 shares NVDA at $480, stop $460 (risk: $20/share = $1,000)

Day 8: NVDA at $510, consolidating above $500 support.
  New setup: pullback to $500 support, stop at $490.
  Add: 25 shares at $500, stop $490 (risk: $10/share = $250)
  
  Combined: 75 shares, avg cost ~$490
  Original stop: $460 (or trailed higher)
  Add stop: $490
  Total risk: original $1,000 + add $250 = $1,250
  Portfolio heat check: $1,250 / equity still within limit
```

### Approval requirement

Scaling in requires FULL approval via `approve-trade`:
- It's a new entry (additional shares).
- It increases exposure.
- The approval payload includes the existing position context.
- The `portfolio-risk-gate` evaluates the combined position.

## Step 5 — Partial Profit-Taking

### When to take partial profits

- Position has reached the first target (from the trade plan)
- Stock is extended (RSI > 75, > 10% above 21 EMA)
- Market regime has weakened and you want to reduce exposure
- Earnings are approaching and you want to lock in gains

### How to execute

1. Sell 50% of the position at the first target level
2. Move the stop on the remaining 50% to breakeven or above
3. Set a second target for the remaining shares (the "runner")
4. Apply a time stop on the runner (additional 5-10 trading days)

### Example

```
Original position: 100 shares MSFT at $400, stop $388, target $424

Day 6: MSFT hits $424 → sell 50 shares at $424
  Realized gain: 50 × $24 = $1,200
  Remaining: 50 shares
  Move stop to $400 (breakeven) or $412 (lock in 1R on remainder)
  Set second target: $440
  Time stop: exit remainder in 10 trading days if $440 not reached
```

## Step 5 — Handling Specific Situations

### Earnings approaching while in a position

If earnings are now within 5 trading days:

| Position status | Action |
|-----------------|--------|
| Profitable ≥ 2R | Take at least 50% profits. Trail stop tight on remainder. Accept earnings risk on a house-money position. |
| Profitable < 2R | Exit 100% before earnings. The risk of giving back gains exceeds the potential of earnings pop. |
| At breakeven | Exit 100%. There's no reason to hold a flat position through a binary event. |
| At a loss | Exit 100%. Holding a losing position into earnings hoping for a recovery is gambling, not trading. |

### Market regime deterioration

If assess-market-regime downgrades during the holding period:

| Regime change | Action |
|---------------|--------|
| RISK_ON → RISK_MODERATE | Tighten stops to swing-low trail if not already. No new entries. |
| RISK_ON/MODERATE → RISK_CAUTIOUS | Take partial profits on winning positions. Tighten all stops. |
| Any → RISK_OFF | Exit weak positions. Trail stops aggressively on strong positions. No new entries. |

### Gap down through stop

If the stock gaps below your stop at market open:
- The stop will trigger at the market price, which may be well below your stop level
- ACCEPT the loss. Do not "hold to recover." The gap invalidated the thesis.
- Record the actual fill price in the trade journal — use the real loss, not the planned loss.
- Do NOT immediately re-enter. Wait for the daily session to close and
  re-evaluate whether the setup is still valid.

### Stock halted

If the stock is halted during trading hours:
- Your stop order is pending but cannot execute during the halt.
- When the halt lifts, the stock may open significantly higher or lower.
- You have NO control during a halt — this is inherent market risk.
- After the halt lifts, verify your stop order status and position.
- Common halt types and expected behavior:
  - **LULD (Limit Up/Limit Down)**: 5-minute pause triggered by rapid
    price move. Usually minor. Stock typically resumes near the halt price.
  - **T1 (News pending)**: Halt for material news. Duration varies
    (minutes to hours). Expect a gap when trading resumes.
  - **T2 (Regulatory)**: Serious. May be extended (hours to days).
    Prepare for significant price impact.
- After the halt lifts: run `reconcile-broker` to verify all states are
  accurate. See `handle-order-error` Scenario 6 for full halt procedure.

### Ex-dividend date while holding

If an ex-dividend date occurs while holding a position:
- The stock opens lower by approximately the dividend amount on the ex-date.
  This is a mechanical adjustment, NOT a technical breakdown.
- **Stop-loss risk**: If your stop is tight (close to current price), the
  ex-date price drop could trigger your stop on a non-technical move.
- **Procedure**:
  1. Check the morning briefing for ex-date alerts.
  2. Compare your stop distance to the dividend amount:
     - If `stop_distance > 2 × dividend_amount`: no adjustment needed.
     - If `stop_distance ≤ 2 × dividend_amount`: consider lowering the
       stop by the dividend amount for that day, then revert to normal
       trailing methodology the next day.
  3. Record the dividend in tax tracking (see `tax-tracking`).
- See `corporate-action-handler` Type 3 for full dividend procedure.

### Corporate action while holding

If a stock split, merger, spinoff, or symbol change occurs:
- See `corporate-action-handler` for the full procedure.
- Key immediate actions:
  - **Split**: Verify share count and cost basis adjusted. Check that
    stop-loss order is active at the adjusted price.
  - **Merger announced**: Evaluate whether to exit and redeploy capital
    or hold through the deal. Merger arbitrage ties up capital.
  - **Spinoff**: You now have two positions. Each needs its own trade
    plan and protective orders.
  - **Symbol change**: Verify position and orders under the new symbol.

### Unexpected news

If material news breaks while holding:
- Positive news (acquisition offer, major contract): Consider tightening
  stop to lock in gains. Do NOT add to the position on emotion.
- Negative news (investigation, earnings warning): Evaluate whether to exit
  immediately or let the stop handle it. Severe negative = exit at market.

## Step 6 — Position Exit

When a position is closed (stop, target, time stop, or discretionary exit):

1. Call `get_positions` to confirm the position is closed
2. Record the exit in the trade journal:
   - Exit price and time
   - Exit reason (stop, target, time stop, discretionary, earnings)
   - Actual R-multiple realized
   - Fees and slippage
3. Call `explain-performance` skill for attribution
4. Wait at least 1 trading day before considering re-entry in the same stock

### Re-entry rules

After a stop-out, re-entry is allowed ONLY if:
- The stock has set up a NEW pattern (not just bounced back to your old entry)
- At least 3 trading days have passed since the stop-out
- The re-entry meets ALL criteria of evaluate-setup independently
- A new trade plan is drafted with fresh risk-sizing

DO NOT re-enter just because "it went back up after I got stopped out."
That's hindsight bias and will destroy discipline.

## Output Format

For each open position, produce a daily status:

```
position_status:
  symbol: TICKER
  entry_date: when entered
  entry_price: fill price
  current_price: latest quote
  shares: quantity held
  unrealized_pnl: dollars and percentage
  current_r_multiple: how many R's of profit or loss
  days_held: count
  max_favorable_excursion: highest price since entry
  max_adverse_excursion: lowest price since entry

  stop_status:
    current_stop: price
    stop_type: INITIAL | TRAILING | BREAKEVEN
    distance_to_stop: percentage
    stop_order_confirmed: true/false

  target_status:
    current_target: price
    distance_to_target: percentage

  thesis_check:
    trend_intact: true/false
    volume_healthy: true/false
    catalyst_change: any new information

  recommended_action: HOLD | TRAIL_STOP | TAKE_PARTIAL | EXIT | ALERT
  action_detail: specific instruction if action is not HOLD
  approval_needed: true/false (true for any modification)
```

## Pitfalls

- **Moving stops down**: The #1 position management mistake. If you're tempted
  to give the trade "more room" by widening the stop, you're wrong. The original
  stop was set at a structural level for a reason. Moving it down means you
  should have sized smaller or skipped the trade.
- **Hoping**: "It will come back" is not a strategy. If the thesis is broken,
  exit. Hope is not a position management tool.
- **Revenge trading**: After a stop-out, the urge to immediately re-enter to
  "get your money back" leads to undisciplined entries and more losses.
- **Monitoring too frequently**: Checking the position every 5 minutes doesn't
  help and hurts decision-making. Check at market open, midday if needed, and
  end of day. Intraday noise is not actionable for swing trades.
- **Ignoring sector context**: Your stock can be fine individually, but if the
  sector is rolling over, the drag will eventually catch up.

## Persistence / Writeback

When position management actions are taken or significant events occur,
persist alerts to the web dashboard.

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

For stop trail adjustments:
```json
{
  "severity": "INFO",
  "category": "TRADE",
  "title": "Stop Trailed: SYMBOL",
  "message": "SYMBOL stop raised from $X to $Y (method: swing-low trail). Locking in X.XR profit.",
  "symbol": "TICKER"
}
```

For missing protective orders (EMERGENCY):
```json
{
  "severity": "CRITICAL",
  "category": "RISK",
  "title": "Missing Stop: SYMBOL",
  "message": "Position SYMBOL has no confirmed stop-loss order. Immediate action required.",
  "symbol": "TICKER",
  "actionLabel": "Fix Now",
  "actionHref": "/orders"
}
```

For earnings proximity warnings:
```json
{
  "severity": "WARNING",
  "category": "TRADE",
  "title": "Earnings in N Days: SYMBOL",
  "message": "SYMBOL reports earnings in N days. Position is at X.XR. Recommend: exit/hold decision.",
  "symbol": "TICKER"
}
```

For time stop approaching:
```json
{
  "severity": "WARNING",
  "category": "TRADE",
  "title": "Time Stop: SYMBOL Day N of M",
  "message": "SYMBOL has been held N of M days. Position at X.XR. Exit if not profitable by close.",
  "symbol": "TICKER"
}
```

## Verification

- Every open position has a confirmed stop-loss order with the broker
- Stop-loss quantity matches position quantity exactly
- No stop has been moved to a LOWER price than the previous stop
- Positions approaching earnings have been evaluated per the earnings rules
- Daily position review was conducted during market hours
- Any recommended action that modifies orders includes an approval requirement
- **Position events were POSTed to `/api/alerts` with appropriate severity.**
- **Critical conditions (missing stops) triggered CRITICAL alerts.**
