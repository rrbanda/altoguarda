---
name: risk-sizing
description: >
  Calculate position size, stop placement, and portfolio-level risk for a
  swing trade. Uses the fixed-fractional risk model (risk a fixed percentage
  of equity per trade). Enforces concentration limits, portfolio heat caps,
  and correlation awareness. Requires account and portfolio data.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Risk-Management, Position-Sizing, Portfolio, Swing-Trading]
    related_skills: [draft-trade-plan, assess-market-regime, manage-position, evaluate-setup]
---

# Risk Sizing

**All tunable values (risk percentages, position limits, heat caps) are in
`references/CONFIG.md`. Read that file for current thresholds before applying
the formulas below. Do NOT use the example numbers in this skill as policy —
they are illustrative only.**

Position sizing is the single most important factor in long-term trading
survival. A great setup with wrong sizing can destroy an account. A mediocre
setup with correct sizing survives to trade another day.

## The Core Formula

```
Position Size (shares) = Risk Amount ($) / Risk Per Share ($)

Where:
  Risk Amount = Account Equity × Risk Percentage
  Risk Per Share = Entry Price - Stop Price
```

### Example

- Account equity: $25,000
- Risk per trade: 0.5% (from risk policy)
- Risk amount: $25,000 × 0.005 = $125
- Entry price: $52.00
- Stop price: $49.00
- Risk per share: $52.00 - $49.00 = $3.00
- Position size: $125 / $3.00 = 41 shares
- Position value: 41 × $52.00 = $2,132 (8.5% of equity)

This is correct — the POSITION SIZE adapts to the STOP DISTANCE so that the
dollar risk is always the same regardless of how tight or wide the stop is.

## Step 1 — Get Current Account State

Gather portfolio data (from context or web app API):
- Account (`/api/portfolio/account`) — current equity, buying power, cash
- Positions (`/api/portfolio/positions`) — all open positions with current market value
- Orders (`/api/orders?status=open`) — any pending/open orders

### Required account values

- **Account equity**: Total account value including all positions at market value.
  This is the BASE for all risk calculations.
- **Buying power**: Available cash for new positions. Must be sufficient for
  the calculated position.
- **Existing exposure**: Sum of all open position values as percentage of equity.

**If account data is stale or unavailable, do NOT calculate sizing. Return an
error. Never guess at account values.**

## Step 2 — Determine Risk Percentage

The risk percentage is the maximum amount of equity you're willing to lose
on THIS trade if the stop is hit.

### Industry guidance on risk per trade

Fidelity teaches the "1% rule" (risk 1% of trading capital per trade).
Schwab recommends 1-2% of account per trade with 5-10% max position size.
These are the accepted ranges for active swing traders.

This system starts conservatively at 0.5% and allows scaling up to 1% as the
strategy is validated. New traders and new strategies should ALWAYS start at
the low end and increase only with evidence of a positive expectancy.

### Base risk percentage by regime

| Market regime | Base risk per trade |
|---------------|---------------------|
| RISK_ON | 0.75% of equity (experienced) or 0.50% (new strategy) |
| RISK_MODERATE | 0.50% of equity |
| RISK_CAUTIOUS | 0.25% of equity |
| RISK_OFF | 0.00% (no new trades) |

### Adjustments to risk percentage

| Factor | Adjustment | Reason |
|--------|-----------|--------|
| A+ setup quality (RISK_ON only) | Up to 1.0% | Only with proven strategy and regime support |
| B-grade setup | Reduce to 0.25% | Lower conviction = lower risk |
| High VIX (> 25) | Reduce by 50% | Gaps and volatility can blow through stops |
| Correlated to existing position | Reduce by 50% | See correlation section below |
| First trade with this strategy | Cap at 0.25% | Prove the strategy works before sizing up |
| Recent losing streak (3+ losses) | Cap at 0.25% | Protect capital during drawdown |

**MAXIMUM risk per trade: 1.0% of equity.** This is a hard cap even though some
sources suggest up to 2%. The reason for a 1% cap: a string of 5 losses at 1%
= 5% drawdown, which is recoverable. At 2% per trade, 5 losses = 10% drawdown,
which is psychologically and financially much harder to recover from. The
Fidelity 1% rule aligns with this cap. Start at 0.5% and earn your way to 1%
with evidence.

## Step 3 — Calculate Position Size

```
risk_amount = account_equity × risk_percentage
risk_per_share = entry_price - stop_price
shares = floor(risk_amount / risk_per_share)
position_value = shares × entry_price
position_pct_of_equity = position_value / account_equity × 100
```

### Position value constraints

After calculating shares from the risk formula, check these hard limits:

| Constraint | Limit | Action if exceeded |
|------------|-------|---------------------|
| Single position value (conservative) | ≤ 10% of equity | Schwab recommends 5-10%. Better for diversification. |
| Single position value (maximum) | ≤ 20% of equity | Absolute hard cap. Only with highest conviction in RISK_ON. |
| Buying power | Must cover position value | Reduce shares or skip trade |
| Minimum shares | ≥ 10 shares | If fewer than 10 shares, the position is too small to manage. Skip. |
| Round lots | Prefer round lots for liquid stocks | Not required but cleaner execution |

**Note on concentration**: Schwab's 5-10% guidance is the more commonly taught
standard. The 20% max is the outer limit for an aggressive swing trader with
a concentrated portfolio (3-5 positions). Most traders should default to 10%
and only go to 20% with clear justification and regime support.

### What happens when stop is wide

If the risk formula produces a very small position (because the stop is far
from entry), that's CORRECT behavior. A wide stop = small position.

Example with wide stop:
- Account: $25,000, Risk: 0.5% = $125
- Entry: $100, Stop: $90, Risk per share: $10
- Shares: 12, Position value: $1,200 (4.8% of equity)

This 4.8% position is appropriate for a trade with a 10% stop. If you
"want a bigger position," the answer is to find a setup with a tighter stop,
NOT to increase the risk percentage.

### What happens when stop is tight

If the risk formula produces a large position (tight stop):
- Entry: $50, Stop: $49 (2% stop)
- Shares: $125 / $1 = 125 shares
- Position value: $6,250 (25% of equity)

This exceeds the 20% concentration limit. Reduce to: $5,000 / $50 = 100 shares.
Actual risk is then reduced to 100 × $1 = $100 (0.4% of equity). This is fine —
the concentration limit protected you from an oversized position.

## Step 4 — Portfolio Heat Check

**Portfolio heat** = the total planned risk across ALL open positions if every
stop is hit simultaneously.

```
portfolio_heat = sum of (shares × risk_per_share) for every open position
portfolio_heat_pct = portfolio_heat / account_equity × 100
```

### Portfolio heat limits

| Regime | Max portfolio heat |
|--------|-------------------|
| RISK_ON | 3.0% of equity |
| RISK_MODERATE | 2.0% of equity |
| RISK_CAUTIOUS | 1.0% of equity |

If adding the new trade would push portfolio heat above the limit, either:
1. Skip the new trade, or
2. Reduce the position size on the new trade to fit within the heat budget, or
3. Close or tighten stops on an existing position to free up heat budget.

### Example

Current positions:
- AAPL: 50 shares, entry $180, stop $174 → risk = 50 × $6 = $300
- MSFT: 30 shares, entry $420, stop $405 → risk = 30 × $15 = $450

Current portfolio heat: $300 + $450 = $750 (3.0% of $25,000)

In RISK_ON regime (3% max), there's no room for a new position. Either
wait for one to close or tighten a stop.

## Step 5 — Correlation Check

Avoid concentrated exposure to correlated positions. If you hold AAPL and
want to buy MSFT, you effectively have double exposure to big-tech.

### Correlation rules

- **Same sector**: Two positions in the same GICS sector count as 1.5×
  concentration. Three = 2×. Reduce individual position sizes accordingly.
- **Same industry**: Two positions in the same industry (e.g., both
  semiconductor stocks) count as 2× concentration. Max one position per
  narrow industry.
- **Macro factor**: If all positions would move in the same direction on a
  "risk-off" day (all beta-sensitive growth stocks), that's correlated.
  Diversify across growth/value/defensive.

### Practical rule

- Maximum 2 positions in the same sector.
- Maximum 1 position in the same narrow industry.
- If adding a correlated position, reduce BOTH positions by 25%.

## Step 6 — Gap-Risk-Adjusted Sizing (Overnight Risk)

**Swing trades are held overnight. Stops do NOT protect against gaps.**

A stock can gap down 5-20% on after-hours earnings, analyst downgrade,
or macro news. Your stop at -5% becomes a fill at -12%. The standard
risk formula sizes for the STOP distance, but the ACTUAL risk is the
GAP distance.

### 6a. Calculate gap-risk exposure

```
# Historical gap analysis for the stock
atr_14 = 14-day Average True Range
avg_gap = average absolute overnight gap over last 60 trading days
max_gap = largest overnight gap in last 252 trading days (1 year)
earnings_gap = average earnings announcement gap (if within 15 days)

# Gap-adjusted worst-case loss
planned_loss = shares × (entry_price - stop_price)
gap_adjusted_loss = shares × entry_price × max(avg_gap * 2, max_gap * 0.5)
```

### 6b. Gap-risk constraint

```
# The gap-adjusted loss must not exceed GAP_RISK_MAX_PCT of equity
if gap_adjusted_loss > account_equity × GAP_RISK_MAX_PCT:
    # Reduce shares so gap-adjusted loss fits within budget
    max_gap_shares = floor(
        (account_equity × GAP_RISK_MAX_PCT) / (entry_price × gap_factor)
    )
    shares = min(shares, max_gap_shares)
```

| Variable | Value | Notes |
|----------|-------|-------|
| `GAP_RISK_MAX_PCT` | 2.0% | Max loss if worst historical gap repeats |
| `GAP_RISK_EARNINGS_MULT` | 2.0 | Multiply gap estimate if earnings within 15 days |

### 6c. Portfolio-level gap stress test

```
# If ALL positions gap adversely simultaneously (market crash scenario)
total_gap_risk = sum(shares × entry × avg_gap × 2) for all positions
if total_gap_risk > account_equity × STRESS_MAX_PCT:
    BLOCK new entries until existing positions close
```

| Variable | Value | Notes |
|----------|-------|-------|
| `STRESS_MAX_PCT` | 8.0% | Max total portfolio loss in simultaneous gap scenario |

### 6d. Worst-case questions (must be answerable before entry)

1. **What if this stock gaps 10%?** Calculate the dollar loss. Is it survivable?
2. **What if all positions gap 5% against you overnight?** Calculate combined loss.
3. **What if you have 3 consecutive stop-outs?** At your risk level, what's the drawdown?

If any answer is "uncomfortable," reduce size further.

## Step 7 — Position Ownership Tagging

**The user has an existing brokerage account with their own positions.
Altoguarda must distinguish positions IT manages from user-managed positions.**

### Tagging mechanism

Every Altoguarda-created order uses a tagged `cOID` (IBKR) or is logged
with a plan ID (Schwab) that identifies it as Altoguarda-managed.

```
cOID format: ar-<plan_id>-<timestamp>
```

### What this means for sizing

- The positions API returns ALL positions (user's + Altoguarda's).
- Filter to Altoguarda-managed positions only when calculating:
  - Portfolio heat
  - Correlation exposure
  - Sector concentration
  - Position count vs `MAX_POSITIONS_*` limits
- Use the FULL account equity (including user positions) for buying power
  and risk percentage calculations — the user's capital IS the capital.
- If user manually holds AAPL and Altoguarda wants to buy AAPL,
  treat it as a CONFLICT and flag for human review.

## Output Format

```
sizing_calculation:
  account_equity: current total equity
  risk_percentage: the chosen risk level with reasoning
  risk_amount: dollar amount at risk
  entry_price: from evaluate-setup
  stop_price: from evaluate-setup
  risk_per_share: entry minus stop
  calculated_shares: raw shares from formula
  adjusted_shares: after constraint checks
  position_value: final dollar value
  position_pct_of_equity: percentage

constraint_checks:
  max_position_value: PASS | ADJUSTED (reduced from X to Y shares)
  buying_power: PASS | FAIL
  minimum_shares: PASS | FAIL (too small to trade)
  portfolio_heat: PASS | ADJUSTED | BLOCKED
  correlation: PASS | ADJUSTED | BLOCKED

portfolio_context:
  current_positions: count
  current_portfolio_heat: dollar and percentage
  heat_after_new_trade: dollar and percentage
  max_allowed_heat: percentage for current regime
  correlated_positions: list of overlapping sector/industry

risk_scenario:
  planned_loss_if_stopped: dollar amount
  gap_risk_loss_estimate: dollar amount (2× planned for volatile)
  all_stops_hit_loss: total portfolio heat in dollars
  consecutive_loss_impact: 3-loss scenario

verdict: SIZED | REDUCED | BLOCKED
blocked_reason: if BLOCKED, why (buying power, heat, correlation, regime)
```

## Pitfalls

- **Dollar-cost thinking**: "I'll buy $5,000 worth" ignores stop distance.
  You could be risking $500 on a trade or $50 depending on where the stop is.
  Always size from RISK, not from dollar amount.
- **Averaging down**: NEVER add to a losing position to "lower the average."
  This is the opposite of risk management. If the stock hits your stop, you
  were wrong. Accept it.
- **Rounding errors**: Use decimal-safe arithmetic. Do not use floating point
  for financial calculations. Round shares DOWN (floor), never up.
- **Stale account data**: If the equity number is from yesterday and the market
  moved 2% today, your sizing is based on wrong data. Always use current equity.
- **Ignoring fees**: For small positions, commissions and bid-ask spread can
  significantly impact R:R. If the expected risk is $50 and round-trip fees
  are $10, your effective R:R is worse than calculated.
- **Emotional sizing**: After a win, the temptation is to "size up." After a
  loss, the temptation is to "make it back." Both are wrong. The formula
  doesn't care about your last trade. Follow it mechanically.

## Verification

- Position size was calculated from the risk formula, not from a dollar amount.
- Risk percentage does not exceed 1.0% of equity for any single trade.
- Position value does not exceed 20% of equity.
- Portfolio heat after the new trade does not exceed the regime-appropriate limit.
- Buying power is sufficient for the position.
- Correlation was checked against existing positions.
- All arithmetic uses the correct entry and stop prices from evaluate-setup.
