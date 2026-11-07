---
name: monthly-review
description: >
  Comprehensive monthly performance analysis: full P&L accounting, equity
  curve review, tax lot check, cost basis reconciliation, strategy
  degradation detection, setup-type breakdown, and parameter tuning
  recommendations. Runs on the first Saturday of each month.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Review, Monthly, Performance, Analysis, Swing-Trading]
    related_skills: [weekly-review, explain-performance, trade-journal, tax-tracking, reconcile-broker]
    blueprint:
      schedule: "0 14 1-7 * 6"
      deliver: origin
      prompt: "Run the monthly trading review."
---

# Monthly Review

**First Saturday of each month. This is the deep analysis that the weekly
reviews build toward. Monthly is where you detect strategy degradation,
validate that the system is profitable, and decide if parameters need tuning.**

## Section 1 — Monthly Performance Summary

### 1a. Aggregate weekly data

Pull all weekly review records from the month (`weekly_review:<date>`).
Combine into monthly aggregates:

```
monthly_performance:
  period: first trading day – last trading day of month
  
  equity_curve:
    starting_equity: month open
    ending_equity: month close
    high_watermark: intra-month peak
    drawdown_from_hwm: if ended below peak
    monthly_return_pct: ((end - start) / start) × 100
    monthly_return_dollar: end - start
    
  trades:
    total_closed: count
    winners: count
    losers: count
    breakeven: count
    win_rate: winners / total
    
  r_multiples:
    total_r: sum of all R-multiples
    average_r: total_r / total_closed
    median_r: middle R value
    largest_win_r: best trade
    largest_loss_r: worst trade
    consecutive_winners_max: longest winning streak
    consecutive_losers_max: longest losing streak
    
  financial:
    gross_profit: sum of winning trade profits
    gross_loss: sum of losing trade losses (absolute)
    net_profit: gross_profit - gross_loss
    profit_factor: gross_profit / gross_loss
    average_win: gross_profit / winners
    average_loss: gross_loss / losers
    payoff_ratio: average_win / average_loss
    
  benchmark:
    spy_monthly_return: S&P 500 monthly %
    relative_performance: portfolio % - SPY %
    correlation_to_spy: rough assessment (high/medium/low)
```

### 1b. Expectancy calculation

Per `explain-performance`:
```
expectancy = (win_rate × average_win_r) - (loss_rate × average_loss_r)
```

- Positive expectancy: the system is working. Continue.
- Near zero: the system is marginal. Monitor closely.
- Negative expectancy: the system is losing money. Flag for review.

### 1c. Equity curve review

Assess the equity curve shape:
- **Uptrending**: Healthy. New highs being made.
- **Flat**: Not making progress. May need parameter adjustment.
- **Downtrending**: Losing money. Consider reducing size or pausing.
- **Volatile**: Large swings. Position sizing may be too aggressive.

Calculate maximum drawdown for the month:
```
max_drawdown = (high_watermark - lowest_equity_point) / high_watermark × 100
```

If max drawdown exceeds 10% in a month, this is a degradation signal.

## Section 2 — Setup-Type Breakdown

Analyze performance by trade setup type:

| Setup type | Trades | Win rate | Avg R | Total R | Notes |
|-----------|--------|----------|-------|---------|-------|
| VCP | | | | | |
| Pullback | | | | | |
| Breakout | | | | | |
| PEAD | | | | | |
| RS Leader | | | | | |
| CANSLIM | | | | | |

### Identify:
- Which setup types are profitable?
- Which setup types are losing money?
- Is there a setup type that should be dropped or de-emphasized?
- Is there a setup type that should be prioritized?

### Action rule:
- Setup type with negative total R over 20+ trades: consider suspending
  that setup type and investigating why.
- Setup type with positive total R and >50% win rate: this is working.
  Consider increasing allocation to it.

## Section 3 — Regime-Correlated Performance

Analyze performance by market regime:

| Regime | Trading days | Trades taken | Win rate | Avg R | Notes |
|--------|-------------|-------------|----------|-------|-------|
| RISK_ON | | | | | |
| MODERATE | | | | | |
| CAUTIOUS | | | | | |
| OFF | | | | | |

### Key questions:
- Are you trading too aggressively in CAUTIOUS regimes?
- Are you missing opportunities in RISK_ON regimes?
- Is the OFF regime being respected (no new trades)?
- How does the regime scaling (CONFIG.md risk percentages) map to actual outcomes?

## Section 4 — Exit Analysis

Analyze exits by reason:

| Exit reason | Count | Avg R | Total R | Avg holding days |
|-------------|-------|-------|---------|-----------------|
| Stop-loss hit | | | | |
| Take-profit hit | | | | |
| Trail stop | | | | |
| Time stop | | | | |
| Discretionary | | | | |
| Earnings exit | | | | |
| Regime change | | | | |

### MFE/MAE analysis (Maximum Favorable/Adverse Excursion):

For each closed trade:
- **MFE**: How far did the trade go in your favor before you exited?
  - If you're consistently exiting far below MFE, your targets may be
    too tight or your trailing method leaves too much on the table.
- **MAE**: How far did the trade go against you before recovering or stopping?
  - If MAE is consistently near or equal to the stop distance, your
    entries may be poorly timed.

### Efficiency ratio:
```
efficiency = actual_profit / MFE
```
- >70%: excellent — capturing most of the move.
- 40-70%: average — room for improvement in trailing/exit methodology.
- <40%: poor — exiting too early or stops too wide relative to the move captured.

## Section 5 — Tax Lot Check

### 5a. Realized gains/losses

Aggregate for the month:
- Short-term realized gains (held < 1 year): taxed as ordinary income.
- Short-term realized losses: offset gains.
- Net realized P&L for the month.
- Running YTD realized P&L.

### 5b. Cost basis reconciliation

Review account data (`/api/portfolio/account`) and positions (`/api/portfolio/positions`).
- Compare broker's reported cost basis for each position to local records.
- Mismatches may indicate corporate actions, missed trades, or data errors.
- Resolve any mismatches using the broker as the source of truth.

### 5c. Wash sale check

Run `tax-tracking` wash sale scan:
- Have any stocks been sold at a loss and repurchased within 30 days?
- If yes, the loss is disallowed for tax purposes and adds to the
  cost basis of the new position.
- Flag affected trades.

## Section 6 — Strategy Degradation Detection

### Warning signals:

| Signal | Threshold | Status |
|--------|-----------|--------|
| Monthly return | < -5% | ⚠️ Investigate |
| Win rate decline | >10pp below 3-month average | ⚠️ Investigate |
| Average R decline | >0.5R below 3-month average | ⚠️ Investigate |
| Max drawdown | >10% in month | ⚠️ Reduce size |
| Consecutive losses | >5 in a row | ⚠️ Pause and review |
| Expectancy | Negative over 20+ trades | 🛑 Pause trading |
| Adherence | <80% | 🛑 Process breakdown |

### Degradation response:

1. **INVESTIGATE**: Review individual trades. Is it bad luck (random
   distribution) or a systematic problem (market changed, strategy
   doesn't work in current conditions)?
2. **REDUCE SIZE**: Cut `RISK_PCT_RISK_ON` (and other regime risk percentages) in half until the issue
   is identified. This limits damage while investigating.
3. **PAUSE TRADING**: Stop taking new trades. Manage existing positions
   with their existing stops/targets. Dedicate time to deep analysis.
4. **PARAMETER REVIEW**: If the strategy worked before but stopped
   working, the market regime may have changed in a way the regime
   model doesn't capture. Consider `quarterly-strategy-review`.

## Section 7 — Parameter Tuning Recommendations

Based on the month's data, identify at most ONE parameter that might
benefit from adjustment:

### Candidates:
- Stop distance (too tight = stopped out on noise; too loose = large losses)
- Target distance (too tight = leaving money; too far = low win rate)
- Risk per trade (too high = volatile equity curve; too low = slow growth)
- Volume threshold (too strict = missing setups; too loose = bad fills)
- Holding period (too short = cutting winners; too long = tying up capital)

### Process:
- Recommend the change but do NOT apply it.
- Changes go through `configure-strategy` with user approval.
- Only one change at a time (per quarterly review rules).
- Requires sufficient data (20+ trades) to evaluate.

## Output Format

```
monthly_review:
  period: month and year
  
  performance:
    monthly_return: percentage and dollar
    total_r: sum
    trades_closed: count
    win_rate: percentage
    expectancy: R per trade
    profit_factor: ratio
    max_drawdown: percentage
    vs_spy: relative performance
    
  setup_analysis: (table by setup type)
  regime_analysis: (table by regime)
  exit_analysis: (table by exit reason)
  
  tax:
    realized_gains_stl: short-term gains
    realized_losses_stl: short-term losses
    net_realized: net for month
    ytd_realized: running total
    wash_sales: count and affected trades
    cost_basis_clean: true/false
    
  degradation:
    signals_triggered: list
    status: HEALTHY | WATCH | INVESTIGATE | PAUSE
    
  recommendation:
    parameter_change: specific suggestion or "none"
    rationale: why
    
  equity_curve: (description of trend)
```

Persist to Hermes memory as `monthly_review:<YYYY-MM>`.

## Persistence / Writeback

Do not call `curl`, the terminal tool, or `execute_code`. End the reply
with one briefing fence and nothing after it. `publish-briefings.py`
POSTs that object. `targetDate` is the first day of the month.

```briefing
{
  "type": "MONTHLY",
  "targetDate": "2026-11-01",
  "regime": "current regime",
  "summary": "One-sentence monthly summary",
  "sections": [
    {"title": "Performance Breakdown", "content": "Closed-trade expectancy and R.", "status": "OK"},
    {"title": "Cost Basis", "content": "Cost-basis check against the broker.", "status": "OK"},
    {"title": "Strategy Health", "content": "Whether the rules still match the month.", "status": "OK"},
    {"title": "Parameter Tuning", "content": "At most one change, or none.", "status": "OK"}
  ],
  "actionItems": ["Leave parameters unchanged unless one rule failed."]
}
```

## Verification

- All weekly reviews for the month are aggregated.
- Every closed trade has an R-multiple and setup type classification.
- Tax lots are reconciled with broker cost basis.
- Wash sale scan completed for the month.
- Strategy degradation signals are checked against thresholds.
- At most ONE parameter change recommendation (not multiple).
- Equity curve trend is assessed.
- The reply ends with one `briefing` fence of type MONTHLY and no terminal or curl call.
