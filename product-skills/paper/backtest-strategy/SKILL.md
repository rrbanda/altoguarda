---
name: backtest-strategy
description: >
  Run historical evaluations of Altoguarda's trading strategies using
  point-in-time data, declared biases, realistic cost models, and
  walk-forward validation. Uses momentum-mcp backtest_strategy tool.
  Produces performance reports with uncertainty bounds and benchmark
  comparisons. A profitable backtest alone is NEVER sufficient for
  live trading — it's one input to the quarterly-strategy-review decision.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Backtesting, Strategy, Validation, Historical, Swing-Trading]
    related_skills: [quarterly-strategy-review, configure-strategy, explain-performance, promote-to-live]
    mode: PAPER
---

# Backtest Strategy — PAPER MODE

**This skill is loaded ONLY by the paper trading agent. Backtesting is a
pre-live validation tool — it runs on historical data during the paper phase.**

**Per the PRD (AR-F15): "Point-in-time strategy tests with declared
bias/coverage/cost limitations." Per performance-and-validation.md:
"A profitable backtest alone is never sufficient."**

**Per the strategy spec: "Given time-stamped bars and a frozen strategy
version, two independent runs produce exactly the same setup decision."**

## Purpose

Backtesting answers: "If I had traded this strategy in the past, what
would the results have been?" But it comes with significant caveats
that must be declared, not hidden.

## Step 1 — Define the Backtest Parameters

Before running any backtest, explicitly define:

```
backtest_definition:
  # What to test
  strategy_version: CONFIG.md version hash
  strategy_rules: list of specific entry/exit rules being tested
  
  # Time window
  start_date: beginning of test period
  end_date: end of test period
  in_sample_pct: what portion is training (typically 60-70%)
  out_of_sample_pct: what portion is validation (30-40%)
  
  # Universe
  universe_filters: exact filters from CONFIG.md
  survivorship_bias_handling: how delisted/merged stocks are treated
  
  # Cost model
  commission_per_trade: IBKR $0.005/share ($1 min) or Schwab $0
  slippage_model: estimated per-trade slippage
  spread_assumption: bid-ask spread cost
  
  # Risk parameters
  starting_capital: simulated account size
  risk_per_trade: from CONFIG.md
  max_positions: from CONFIG.md
  position_sizing: from risk-sizing methodology
  
  # Benchmark
  benchmark: SPY (buy-and-hold)
  risk_free_rate: current T-bill rate for Sharpe calculation
```

## Step 2 — Bias Awareness and Mitigation

### Biases that MUST be declared:

| Bias | What it is | Mitigation |
|------|-----------|------------|
| **Survivorship bias** | Testing only on stocks that still exist today. Failed/delisted stocks are excluded, inflating results. | Use point-in-time universe that includes delisted stocks. If data doesn't support this, DECLARE the bias. |
| **Look-ahead bias** | Using information that wasn't available at the time of the trade decision (e.g., revised earnings, adjusted data). | Use point-in-time data feeds. Ensure no future data leaks into decisions. |
| **Data-snooping bias** | Testing many strategy variants on the same data until one looks good. The "winning" strategy may be overfit to the specific dataset. | Use in-sample/out-of-sample split. Track how many variants were tested (multiple testing correction). |
| **Selection bias** | Cherry-picking the time period that shows the best results. | Test across multiple market regimes (bull, bear, sideways). |
| **Overfitting** | Adding rules until the strategy perfectly fits historical data but fails on new data. | Keep rules simple. Fewer parameters = less overfitting risk. |

### For each backtest report, state:

```
bias_declaration:
  survivorship_bias: MITIGATED | PRESENT (describe)
  look_ahead_bias: MITIGATED | PRESENT (describe)
  data_snooping: variants_tested: N (higher N = more concern)
  time_period_selection: rationale for chosen period
  overfitting_risk: LOW | MEDIUM | HIGH (based on rule complexity)
```

## Step 3 — Run the Backtest

### Using momentum-mcp `backtest_strategy` tool:

Call with the defined parameters. The tool simulates trading the strategy
over the historical period.

### If momentum-mcp backtest is unavailable:

Manual walk-through approach:
1. For each trading day in the period:
   a. Run `assess-market-regime` logic with historical data.
   b. Run `scan-market` logic with historical data.
   c. Apply `evaluate-setup` criteria to candidates.
   d. Apply `risk-sizing` to qualifying setups.
   e. Simulate entries (at the next day's open, not at the signal close).
   f. Track stops and targets against subsequent price action.
   g. Record entries, exits, and P&L.
2. This is slow but produces a transparent trade-by-trade record.

### Slippage modeling:

- Entry: assume fill at the signal price + `BACKTEST_ENTRY_SLIPPAGE_PCT` (CONFIG.md).
  For limit orders, assume fill at the limit price on the day the stock
  trades at or below the limit.
- Exit (stop): assume fill at the stop price - `BACKTEST_STOP_SLIPPAGE_PCT`.
  For gaps through the stop, use the actual open price.
- Exit (target): assume fill at the target price.

## Step 4 — Analyze Results

### Per-trade statistics:

For each simulated trade, record:
- Entry date, price, and quantity
- Exit date, price, and reason
- R-multiple achieved
- Holding period
- Setup type (which scan/pattern triggered the trade)

### Aggregate metrics:

Calculate using the same methodology as `explain-performance`:

```
backtest_results:
  period: start_date to end_date
  
  trades:
    total: count
    winners: count
    losers: count
    breakeven: count
    win_rate: percentage
    
  r_multiples:
    total_r: sum
    average_r: mean
    median_r: middle value
    best_trade: symbol and R
    worst_trade: symbol and R
    standard_deviation: R volatility
    
  financial:
    gross_profit: sum of winners
    gross_loss: sum of losers
    net_profit: gross_profit - gross_loss
    profit_factor: gross_profit / gross_loss
    expectancy: (win_rate × avg_win) - (loss_rate × avg_loss)
    
  risk_metrics:
    max_drawdown: peak-to-trough percentage
    max_drawdown_duration: trading days
    recovery_factor: net_profit / max_drawdown
    sharpe_ratio: (annualized_return - risk_free) / annualized_volatility
    sortino_ratio: using downside deviation only
    calmar_ratio: annualized_return / max_drawdown
    
  benchmark:
    spy_return: buy-and-hold SPY over same period
    alpha: strategy return - spy return (risk-adjusted)
    beta: strategy sensitivity to market
    
  by_setup_type:
    VCP: trades, win_rate, avg_R
    Pullback: trades, win_rate, avg_R
    Breakout: trades, win_rate, avg_R
    PEAD: trades, win_rate, avg_R
    
  by_regime:
    RISK_ON: trades, win_rate, avg_R
    MODERATE: trades, win_rate, avg_R
    CAUTIOUS: trades, win_rate, avg_R
    
  equity_curve: description of progression
```

## Step 5 — Walk-Forward Validation

### In-sample / out-of-sample split:

1. **In-sample period** (60-70% of data): Used to develop and tune the
   strategy rules. This is where you optimize parameters.
2. **Out-of-sample period** (30-40% of data): Used to validate. The
   strategy must perform well on data it was NOT tuned on.

### Walk-forward procedure:

1. Define N windows (e.g., 6-month in-sample, 3-month out-of-sample).
2. For each window:
   a. "Train" (confirm rules work) on the in-sample period.
   b. Test (validate) on the out-of-sample period.
   c. Record out-of-sample results.
3. Aggregate all out-of-sample results — this is the most honest
   performance estimate.

### Red flags in walk-forward:

| Signal | Meaning |
|--------|---------|
| In-sample great, out-of-sample poor | Overfitting — rules are too tuned to historical noise |
| Results vary wildly across windows | Strategy is regime-dependent — works in some markets, not others |
| Drawdowns cluster in specific periods | Strategy fails in certain market conditions (identify which) |
| Out-of-sample expectancy is negative | Strategy doesn't work. Don't trade it. |

## Step 5a — Regime-Filtered Analysis (GAP-S4)

**A strategy that only works in bull markets is not a strategy — it's
leveraged beta.** Break out performance by market regime to identify
whether the strategy adds value or just rides the tide.

### Regime segmentation

Classify each trading day in the backtest into one of:
- **Bull trending** — SPY above rising 50 and 200 SMA, breadth > 60%
- **Bull correction** — SPY in drawdown 5-10%, above 200 SMA
- **Range-bound** — SPY within 5% range for 20+ days, mixed breadth
- **Bear rally** — SPY below 200 SMA but bouncing
- **Bear trending** — SPY below declining 50 and 200 SMA, breadth < 40%

### Required analysis

```
regime_analysis:
  for each regime_type:
    days_in_regime: count
    trades_taken: count
    trades_skipped_by_filter: count
    win_rate: percentage
    avg_r: mean R-multiple
    total_r: sum of R-multiples
    max_drawdown: peak-to-trough in this regime
    best_trade: symbol and R
    worst_trade: symbol and R
```

### Key questions to answer

1. **Does the RISK_OFF filter prevent enough losses?** Compare "all trades"
   vs "trades with RISK_OFF filter active." The filter should prevent the
   worst trades while missing few good ones.

2. **Is there a regime where the strategy consistently loses?** If yes,
   that regime should be added to the filter (no trading in that regime).

3. **What percentage of returns come from bull-trending days?** If > 80%,
   the strategy may just be leveraged SPY. Compare risk-adjusted returns
   vs buy-and-hold SPY in the same regimes.

4. **Does the strategy survive a 2022-style bear market?** Backtest must
   include at least one bear market period. If no bear period in the data,
   DECLARE this gap explicitly.

## Step 5b — Stock Selection Validation (GAP-S5)

**Test whether the SELECTION process adds value, separate from the
TIMING process.**

### Selection-only analysis

```
Compare:
  A. Altoguarda's VCP selections (but entered at random times within the base)
  B. Random selections from the same universe (but entered at VCP pivot points)
  C. Altoguarda's full pipeline (VCP selection + VCP timing)

If A ≈ C: selection is doing the work, timing is noise
If B ≈ C: timing is doing the work, selection is noise
If C >> A and C >> B: both selection and timing add value
If C ≈ random: neither adds value — the strategy doesn't work
```

### Hit rate by RS ranking

```
Split the universe by RS rating into quartiles:
  Q1: RS 90-99 (strongest)
  Q2: RS 80-89
  Q3: RS 70-79
  Q4: RS < 70 (filtered out by SEPA but test for comparison)

Report win rate and avg R for each quartile.
Expected: Q1 should significantly outperform Q4.
If Q1 ≈ Q4: RS filtering is not adding value.
```

### Go / No-Go for Selection

| Test | Minimum for GO |
|------|---------------|
| VCP selection outperforms random selection | By ≥ 0.2R per trade |
| Q1 RS outperforms Q3 RS | By ≥ 10% win rate |
| Full pipeline outperforms selection-only | By ≥ 0.1R per trade |

If selection validation fails, the strategy needs redesign at the
scan/selection layer before backtest-level tuning is meaningful.

## Step 6 — Go / No-Go Criteria

### Minimum thresholds for a strategy to be considered tradeable:

| Metric | Minimum | Ideal |
|--------|---------|-------|
| Out-of-sample expectancy | > 0 (positive) | > 0.3R per trade |
| Out-of-sample win rate | > 35% | > 45% |
| Profit factor | > 1.2 | > 1.5 |
| Max drawdown | < 20% | < 10% |
| Sample size (out-of-sample) | > 30 trades | > 100 trades |
| Sharpe ratio | > 0.5 | > 1.0 |
| Works across regimes | At least 2 of 3 regimes | All non-OFF regimes |

### Decision framework:

| Result | Decision |
|--------|----------|
| All minimums met, out-of-sample confirms | PROCEED to paper trading |
| Minimums met but small sample | PROCEED to paper with extended evaluation period |
| Some minimums not met but close | INVESTIGATE — identify which rules are weak |
| Out-of-sample expectancy negative | DO NOT TRADE — strategy needs redesign |
| Only works in one regime type | CONDITIONAL — only deploy in that regime, sit out others |

### What a passing backtest means:

"The strategy showed promise in historical data with declared biases and
limitations. It is eligible for paper trading evaluation. It is NOT
proven to be profitable in live markets."

### What a passing backtest does NOT mean:

- The strategy WILL be profitable going forward.
- Past returns will repeat.
- The strategy is safe to trade with real money.
- The results account for all real-world factors.

## Step 7 — Document and Store Results

```
backtest_record:
  run_id: unique identifier
  run_date: when the backtest was executed
  
  definition: (from Step 1)
  bias_declaration: (from Step 2)
  results: (from Step 4)
  walk_forward: (from Step 5)
  go_no_go: decision and rationale
  
  strategy_version: CONFIG.md hash at test time
  data_source: which MCP tools/data were used
  
  notes: observations, caveats, recommendations
```

Store in Hermes memory as `backtest:<run_id>`.

Reference in `quarterly-strategy-review` and `promote-to-live`.

## Verification

- Backtest parameters were explicitly defined before running.
- All known biases are declared (not hidden).
- Walk-forward validation was performed (not just in-sample).
- Slippage and costs were modeled (not ignored).
- Results are compared to a benchmark (not evaluated in isolation).
- Go/no-go decision is documented with specific metric values.
- A passing backtest is NOT presented as proof of future profitability.
- Strategy version is locked during the backtest (no mid-test changes).
