---
name: quarterly-strategy-review
description: >
  Quarterly decision point: continue, adjust, or suspend the trading strategy.
  Walk-forward validation of recent performance against historical expectations.
  Controlled rule change proposals — one variable at a time, with sufficient
  sample size. Full strategy health assessment.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Review, Quarterly, Strategy, Validation, Swing-Trading]
    related_skills: [monthly-review, configure-strategy, explain-performance]
    blueprint:
      schedule: "0 14 1-7 1,4,7,10 6"
      deliver: origin
      prompt: "Run the quarterly strategy review."
---

# Quarterly Strategy Review

**First Saturday of January, April, July, October. This is the
highest-level review — the strategy continuation decision. Am I doing
the right thing, and should I keep doing it?**

## Section 1 — Quarterly Performance Aggregate

### 1a. Compile monthly reviews

Pull the 3 monthly reviews for the quarter (`monthly_review:<YYYY-MM>`).
Aggregate into quarterly metrics:

```
quarterly_performance:
  period: Q1/Q2/Q3/Q4 YYYY
  
  equity:
    starting: quarter start
    ending: quarter end
    quarterly_return_pct: percentage
    quarterly_return_dollar: absolute
    annualized_return: (1 + quarterly_return)^4 - 1
    
  trades:
    total_closed: count
    win_rate: percentage
    average_r: R per trade
    total_r: sum
    expectancy: weighted R
    
  risk_metrics:
    max_drawdown: worst intra-quarter drawdown
    recovery_factor: total_return / max_drawdown
    sharpe_approximation: (avg_daily_return / std_daily_return) × √252
    profit_factor: gross_profit / gross_loss
    
  benchmark:
    spy_quarterly_return: S&P 500 quarterly %
    relative_alpha: portfolio % - SPY %
    tracking_error: volatility of relative returns
```

### 1b. Rolling performance context

Compare this quarter to previous quarters:

| Quarter | Return | Win rate | Avg R | Max DD | vs SPY |
|---------|--------|----------|-------|--------|--------|
| Current | | | | | |
| Prior Q | | | | | |
| 2 Qs ago | | | | | |
| 3 Qs ago | | | | | |

Trend: improving, stable, or degrading?

## Section 2 — Walk-Forward Validation

### 2a. What is walk-forward validation?

Compare the strategy's recent out-of-sample performance against its
historical (in-sample) characteristics. If the strategy was designed
to produce X, is it producing X?

### 2b. Expected vs actual comparison

| Metric | Expected (historical/design) | Actual (this quarter) | Delta |
|--------|------------------------------|----------------------|-------|
| Win rate | per CONFIG.md baseline | actual | |
| Avg winner R | expected from backtests | actual | |
| Avg loser R | should be near -1R | actual | |
| Expectancy | positive | actual | |
| Max drawdown | designed tolerance | actual | |
| Trades per month | expected frequency | actual | |

### 2c. Statistical significance

With N trades this quarter:
- Is the sample size sufficient to draw conclusions?
  - <20 trades: insufficient. Trends may be random noise.
  - 20-50 trades: marginal. Can detect large deviations.
  - >50 trades: adequate for meaningful analysis.
- Are the results within normal statistical variation?
  - A strategy with 50% win rate can have a streak of 5 losses in a row
    purely from randomness. Don't overreact to normal variance.

### 2d. Regime attribution

How much of the quarterly performance is explained by market conditions?
- If SPY was down 10% and you were flat, that's good alpha.
- If SPY was up 15% and you were up 5%, you underperformed.
- Separate skill from market conditions.

## Section 3 — Strategy Continuation Decision

### Decision framework:

| Condition | Decision | Action |
|-----------|----------|--------|
| Positive expectancy, positive alpha, drawdown within tolerance | CONTINUE | No changes needed |
| Positive expectancy, negative alpha, acceptable drawdown | CONTINUE with monitoring | The strategy works but lags the market. May be okay for risk-adjusted returns. |
| Negative expectancy, <20 trades | CONTINUE with reduced size | Insufficient data. Cut risk in half and collect more trades. |
| Negative expectancy, >20 trades, within 1 standard deviation | INVESTIGATE | May be normal variance. Deep dive into individual trades. |
| Negative expectancy, >20 trades, beyond 1 standard deviation | SUSPEND new entries | Strategy may be broken. Manage existing positions to close, stop new trading. |
| Max drawdown exceeded tolerance | SUSPEND | Capital preservation. Stop and review. |

### If CONTINUE:
- Set next quarter's expectations based on this quarter's data.
- Move to Section 4 for potential parameter tuning.

### If INVESTIGATE:
- Analyze: is the market in a regime the strategy wasn't designed for?
- Analyze: have market microstructure changes affected execution?
- Analyze: has the user's adherence degraded (emotional trading)?
- Come back with findings and a specific proposal.

### If SUSPEND:
- Stop all new entries immediately.
- Manage existing positions with current stops/targets (don't abandon them).
- Set conditions for resumption (e.g., "resume when regime returns to
  MODERATE or better and I've identified the cause of degradation").

## Section 4 — Rule Change Proposals

### The ONE change at a time rule

Per `configure-strategy`: only propose ONE parameter change per quarter.
This is non-negotiable. Changing multiple variables simultaneously makes
it impossible to attribute the impact.

### Change proposal process:

1. **Identify the candidate**: Based on the quarterly data, which single
   parameter would have the most impact?

2. **Formulate the hypothesis**: "If I change X from A to B, I expect Y
   to improve because Z."
   - Example: "If I tighten time stops from 20 days to 15 days, I expect
     to reduce capital drag because 60% of my time-stop exits ended up
     as losses after 15 days anyway."

3. **Backtest evidence** (if available): Does historical data support this
   change? Use momentum-mcp or manual analysis to check.

4. **Risk assessment**: What's the downside of this change?
   - Example: "Tighter time stops might cut some winners short that
     needed more time to develop."

5. **Minimum evaluation period**: How many trades before we can evaluate
   the change? (Minimum 20 trades, ideally 30-50.)

6. **Rollback criteria**: Under what conditions do we revert?
   - Example: "If win rate drops below 35% after 20 trades with the
     new time stop, revert to 20 days."

### Proposal format:

```
rule_change_proposal:
  parameter: CONFIG.md variable name
  current_value: what it is now
  proposed_value: what to change it to
  hypothesis: why this change should help
  supporting_evidence: data from this quarter
  risk: potential downside
  evaluation_period: minimum trades before assessment
  rollback_criteria: when to revert
  approved: PENDING (requires user approval via configure-strategy)
```

## Section 5 — Market Environment Assessment

### 5a. Macro context

- What was the dominant market narrative this quarter?
  (Fed policy, earnings season, geopolitical events)
- How did it affect the strategy's opportunity set?
- Is the narrative likely to continue or shift?

### 5b. Strategy fit

- Is the current market conducive to swing trading?
  - Trending markets: good for breakout and momentum strategies.
  - Range-bound markets: good for mean-reversion and pullback strategies.
  - Volatile/choppy markets: difficult for all strategies.
- Should the scan strategy mix be adjusted for the current environment?

### 5c. Forward outlook

- What market conditions are expected next quarter?
- Are there major known events (elections, central bank policy changes,
  seasonal patterns)?
- How should portfolio exposure be positioned?

## Section 6 — Operational Health

### 6a. System reliability

- Were there any broker API outages this quarter?
- Were there any missed reconciliations?
- Were there any unprotected positions (even briefly)?
- Were there any emergency procedures invoked?

### 6b. Process health

- Quarterly average adherence rate (from weekly reviews).
- Were improvement focuses carried through?
- Are the morning briefings and end-of-day reviews running consistently?

### 6c. Data quality

- Were there any stale data incidents?
- Were any trades entered with incorrect or missing data?
- Are all MCP servers functioning reliably?

## Output Format

```
quarterly_review:
  quarter: Q[1-4] YYYY
  
  performance:
    quarterly_return: percentage
    annualized_return: percentage
    total_r: sum
    expectancy: R per trade
    max_drawdown: percentage
    vs_spy: relative alpha
    
  walk_forward:
    expected_vs_actual: summary table
    statistical_significance: adequate/insufficient
    
  decision: CONTINUE | INVESTIGATE | SUSPEND
  decision_rationale: brief explanation
  
  rule_change:
    proposal: specific change or "none"
    status: PENDING_APPROVAL | NOT_PROPOSED
    
  market_outlook:
    current_regime: level
    forward_view: brief
    strategy_fit: good/moderate/poor
    
  operational:
    system_reliability: GREEN/YELLOW/RED
    process_health: adherence rate
    
  next_quarter_targets:
    trades: expected count
    return: target range
    focus_areas: list
```

Persist to Hermes memory as `quarterly_review:<YYYY-Q#>`.

## Persistence / Writeback

Do not call `curl`, the terminal tool, or `execute_code`. End the reply
with one briefing fence and nothing after it. `publish-briefings.py`
POSTs that object. `targetDate` is the first day of the quarter.

```briefing
{
  "type": "QUARTERLY",
  "targetDate": "2026-10-01",
  "regime": "current regime",
  "summary": "One-sentence quarterly summary",
  "sections": [
    {"title": "Strategy Decision", "content": "Continue, investigate, or suspend, and why.", "status": "OK"},
    {"title": "Walk-Forward Results", "content": "Expected versus actual on closed trades.", "status": "OK"},
    {"title": "Rule Change Proposal", "content": "At most one change, or none.", "status": "OK"}
  ],
  "actionItems": ["Do not change more than one rule."]
}
```

## Verification

- All 3 monthly reviews are aggregated.
- Walk-forward comparison is completed with specific numbers.
- Strategy continuation decision is explicitly stated with rationale.
- At most ONE rule change is proposed (or "none").
- If a change is proposed, it includes hypothesis, evidence, and rollback criteria.
- Market environment assessment considers next-quarter forward outlook.
- Operational health is assessed (system and process).
- The reply ends with one `briefing` fence of type QUARTERLY and no terminal or curl call.
