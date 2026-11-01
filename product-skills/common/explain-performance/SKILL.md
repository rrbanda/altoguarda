---
name: explain-performance
description: >
  Analyze and explain trading performance using broker-confirmed fills and
  fees. Computes R-multiples, expectancy, profit factor, win rate, drawdown,
  and benchmark comparison. Separates paper vs live results. Uses trading state
  for fill/fee data and momentum-mcp for benchmark history. Never fabricates
  returns or overstates results.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Performance, Analytics, P&L, Risk, Swing-Trading]
    related_skills: [trade-journal, manage-position, risk-sizing]
---

# Explain Performance

Measure what actually happened with real broker data. The purpose is honest
self-assessment, not marketing. Every metric here should help answer:
"Is the strategy working, and should I continue, adjust, or stop?"

## Data Sources — Broker is the Authority

1. Review account data (from context or `/api/portfolio/account`) for current equity
2. Review performance stats (`/api/performance/stats`) for equity curve over time
3. Review trade history (`/api/performance/trades`) for all completed orders
4. Review open positions (from context or `/api/portfolio/positions`) for unrealized P&L

NEVER use estimated or cached prices. ALWAYS use broker-confirmed fill
prices and fees for realized P&L calculations.

## Step 1 — Individual Trade Metrics

For each closed trade, calculate:

### R-Multiple

The R-multiple expresses the outcome in units of the initial risk taken.

```
R-multiple = Actual profit or loss / Initial risk per share
           = (Exit price - Entry price) / (Entry price - Initial stop price)

Example:
  Entry: $50, Stop: $47, Exit: $56
  Initial risk per share: $50 - $47 = $3 (this is 1R)
  Profit per share: $56 - $50 = $6
  R-multiple: $6 / $3 = +2.0R (won 2× the amount risked)

Example (loss):
  Entry: $50, Stop: $47, Exit: $47.50 (stopped out with slippage)
  Loss per share: $50 - $47.50 = $2.50
  R-multiple: -$2.50 / $3 = -0.83R (lost less than 1R due to tight exit)
```

### Trade efficiency

How much of the available move did you capture?

```
Max Favorable Excursion (MFE) = highest price during the trade - entry
Max Adverse Excursion (MAE) = entry - lowest price during the trade
Efficiency = Actual profit / MFE × 100%

Example:
  Entry $50, high during trade $59, exit $56
  MFE = $9, Actual = $6, Efficiency = 67%
```

High MFE with low efficiency means you're leaving money on the table (exiting
too early or trailing too tight). High MAE means the trade went against you
significantly before working (sizing or entry timing issue).

### Per-trade record

```
trade:
  symbol: TICKER
  entry_date: date
  entry_price: fill price
  exit_date: date
  exit_price: fill price
  shares: quantity
  direction: LONG
  gross_pnl: dollars (before fees)
  fees: commissions + SEC fees
  net_pnl: dollars (after fees)
  r_multiple: decimal
  holding_days: count
  setup_type: PULLBACK | VCP | BREAKOUT | PEAD
  exit_reason: STOP | TARGET | TIME_STOP | DISCRETIONARY | EARNINGS
  mfe: dollars per share
  mae: dollars per share
  efficiency: percentage
```

## Step 2 — Aggregate Strategy Metrics

### Win rate

```
Win Rate = Winning trades / Total trades × 100%
```

Win rate alone is meaningless. A 30% win rate is fine if the average winner is 3R
and the average loser is 0.8R. A 70% win rate is terrible if the average winner
is 0.5R and the average loser is 2R.

### Average win vs average loss (in R)

```
Average Win (R) = sum of positive R-multiples / number of winners
Average Loss (R) = sum of negative R-multiples / number of losers
```

Healthy swing-trade profile:
- Average win: 1.5R to 3.0R
- Average loss: 0.5R to 1.0R
- Win rate: 40-55%

### Expectancy (E)

The expected R-multiple per trade. This is THE most important metric.

```
Expectancy = (Win Rate × Avg Win R) - (Loss Rate × Avg Loss R)

Example:
  Win rate: 45%, Avg win: 2.2R
  Loss rate: 55%, Avg loss: 0.8R
  Expectancy = (0.45 × 2.2) - (0.55 × 0.8) = 0.99 - 0.44 = +0.55R
```

**Interpretation:**
- Expectancy > 0: The strategy has a positive edge. Continue.
- Expectancy 0 to +0.2R: Marginal edge. Fees and slippage may eat it. Investigate.
- Expectancy < 0: The strategy is losing money. Stop trading it and analyze why.

### Profit factor

```
Profit Factor = Gross profits / Gross losses (absolute value)

Example:
  Total profits from winners: $3,200
  Total losses from losers: $1,800
  Profit factor: $3,200 / $1,800 = 1.78
```

| Profit factor | Interpretation |
|---------------|----------------|
| < 1.0 | Losing strategy. Stop. |
| 1.0 - 1.2 | Breakeven after fees. Marginal. |
| 1.2 - 1.5 | Modest edge. Acceptable for early strategy. |
| 1.5 - 2.0 | Good. Solid swing-trade performance. |
| 2.0 - 3.0 | Excellent. Strong edge. |
| > 3.0 | Exceptional or insufficient sample size. Verify. |

### Payoff ratio

```
Payoff Ratio = Average Win / Average Loss (in dollars)

A payoff ratio > 2.0 means your winners are 2× your losers on average.
```

## Step 3 — Portfolio-Level Metrics

### Total return

```
Total Return = (Current equity - Starting equity) / Starting equity × 100%
```

Separate and clearly label:
- **Realized return**: From closed trades only
- **Unrealized return**: From open positions at current market value
- **Total return**: Realized + unrealized
- **Net return**: After all fees, commissions, and slippage

### Maximum drawdown

The largest peak-to-trough decline in the equity curve.

```
Max Drawdown = (Peak equity - Trough equity) / Peak equity × 100%
```

Use the performance stats (`/api/performance/stats`) to compute this from the actual
equity curve, not from trade-level data.

| Drawdown | Assessment |
|----------|------------|
| < 5% | Healthy risk management |
| 5-10% | Normal for active swing trading |
| 10-15% | Concerning. Review sizing and setup quality. |
| 15-20% | Significant. Consider reducing position sizes. |
| > 20% | Serious. Pause new trades. Full strategy review. |

### Recovery factor

```
Recovery Factor = Net Profit / Max Drawdown

A recovery factor > 3.0 means profit has been 3× the worst drawdown.
Below 1.0 means you haven't recovered from the worst drawdown yet.
```

### Sharpe ratio (simplified)

```
Sharpe = (Average daily return - Risk-free rate) / Std dev of daily returns
        annualized by × sqrt(252)
```

Use the equity curve daily returns from `get_portfolio_history`.
A Sharpe > 1.0 is good. > 2.0 is excellent. < 0.5 is poor risk-adjusted performance.

## Step 4 — Benchmark Comparison

Compare performance against SPY buy-and-hold over the same period.

1. Call `get_historical_data` (momentum-mcp) for SPY daily bars covering the
   same date range as your trading activity.
2. Calculate SPY total return over the same period.

```
Alpha = Your return - SPY return (same period)
```

If alpha is negative, you're underperforming a simple index fund. This doesn't
mean the strategy is bad (it may have lower drawdown), but it's important context.

Also compare:
- Your max drawdown vs SPY's max drawdown over the same period
- Your Sharpe vs SPY Sharpe
- Are you being COMPENSATED for the additional work and risk of active trading?

## Step 5 — Performance by Category

Break down results by:

### By setup type

| Setup type | Trades | Win rate | Avg R | Expectancy | Notes |
|------------|--------|----------|-------|------------|-------|
| PULLBACK | N | XX% | X.XR | +X.XR | |
| VCP | N | XX% | X.XR | +X.XR | |
| BREAKOUT | N | XX% | X.XR | +X.XR | |
| PEAD | N | XX% | X.XR | +X.XR | |

This reveals which setups are actually making money and which are dragging
performance down.

### By market regime

Did you trade differently (and appropriately) in different regimes?

| Regime | Trades | Win rate | Avg R | Notes |
|--------|--------|----------|-------|-------|
| RISK_ON | N | XX% | X.XR | Should be highest expectancy |
| RISK_MODERATE | N | XX% | X.XR | Slightly lower is expected |
| RISK_CAUTIOUS | N | XX% | X.XR | Should be fewer trades |
| RISK_OFF | N | XX% | X.XR | Should be 0 or minimal trades |

If you took many trades in RISK_OFF and they lost money, the regime filter
is not being followed.

### By exit reason

| Exit reason | Trades | Avg R | Notes |
|-------------|--------|-------|-------|
| TARGET | N | +X.XR | Winners that hit the plan |
| TRAILING_STOP | N | +X.XR | Winners that ran beyond target |
| TIME_STOP | N | X.XR | Usually small win or small loss |
| INITIAL_STOP | N | -X.XR | Losses that worked as planned |
| DISCRETIONARY | N | X.XR | Were your judgment exits good? |

### By day of week and holding period

Some traders find patterns in when they enter and how long they hold.
Look for:
- Entries on Monday vs Friday (Friday entries have weekend gap risk)
- Optimal holding period (are your 3-day trades better than 10-day trades?)

## Step 6 — Honesty Checks

### Are you fooling yourself?

- **Small sample warning**: With fewer than 30 trades, metrics are statistically
  unreliable. Note this prominently. Don't annualize a 2-month paper sample.
- **Cherry-picking**: Are you counting only closed winners and ignoring open losers?
  Include unrealized P&L in total return.
- **Survivorship**: You can't see the trades you DIDN'T take. The setups you
  skipped might have been winners. This is unmeasurable but worth noting.
- **Cost reality**: Did you include commissions, SEC fees, and slippage in the
  P&L? For a $125 risk trade, $5 round-trip commission is 4% of the risk amount.
- **Paper vs live disclaimer**: Paper trading results may not reflect actual
  execution. Fills are often better in paper. Slippage is often worse in live.
  Label paper results as "PAPER — NOT VERIFIED LIVE PERFORMANCE."

### Strategy degradation signals

Red flags that the strategy may be deteriorating:
- Win rate declining over a rolling 20-trade window
- Average winner R shrinking (exits getting tighter)
- Average loser R growing (stops getting wider or gaps increasing)
- Expectancy trending toward zero
- Increasing correlation with SPY (losing independent edge)

If you detect degradation, REDUCE POSITION SIZE to minimum while investigating.
Do not continue at full size hoping it "comes back."

## Output Format

```
performance_report:
  period: start_date to end_date
  mode: PAPER | LIVE
  account: account alias (never full ID)

  summary:
    total_return_pct: X.X%
    total_return_dollars: $X,XXX
    total_trades: N
    open_positions: N
    realized_pnl: $X,XXX
    unrealized_pnl: $X,XXX
    fees_total: $XXX

  core_metrics:
    win_rate: XX%
    avg_win_r: X.XR
    avg_loss_r: X.XR
    expectancy: +X.XR per trade
    profit_factor: X.XX
    payoff_ratio: X.X
    max_drawdown_pct: X.X%
    max_drawdown_dollars: $X,XXX
    recovery_factor: X.X
    sharpe_ratio: X.XX

  benchmark:
    spy_return_same_period: X.X%
    alpha: +/-X.X%
    spy_max_drawdown: X.X%
    risk_adjusted_comparison: summary

  by_setup_type: [table as above]
  by_regime: [table as above]
  by_exit_reason: [table as above]

  honesty_checks:
    sample_size_adequate: true/false (>30 trades?)
    paper_live_label: PAPER | LIVE
    costs_included: true/false
    degradation_signals: [list or "none detected"]

  recommendations:
    continue_strategy: YES | REDUCE_SIZE | REVIEW | STOP
    reasoning: one paragraph
    areas_to_improve: specific observations
```

## Pitfalls

- **Annualizing short periods**: 20% in one month ≠ 240% annual. Small samples
  have huge variance. Report actual period returns.
- **Gross vs net**: Always report NET of fees. A strategy that makes 5% gross
  but costs 3% in fees and slippage is making 2%, not 5%.
- **P&L in dollars vs percentage**: Both matter. $500 profit is different on a
  $10,000 account (5%) vs a $100,000 account (0.5%).
- **Comparing paper to live**: Paper fills are usually better. Never assume
  paper results will replicate in live trading.
- **Ignoring losing periods**: Cherry-picking the best month is dishonest.
  Show the full equity curve including drawdowns.

## Verification

- All P&L figures trace to broker-confirmed fills (not estimated prices).
- Fees are included in net P&L calculations.
- R-multiple calculations use the INITIAL stop (not a trailed stop) as 1R.
- Benchmark comparison covers the SAME date range as trading activity.
- Paper results are clearly labeled as paper.
- Sample size warning is included if fewer than 30 closed trades.
- No implied guarantee of future returns.
