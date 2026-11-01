---
name: demo-replay
description: >
  Demonstrate the complete Altoguarda trading lifecycle using historical
  market data. Replays past market sessions through the full skill pipeline
  (scan → evaluate → plan → execute → manage → review) with clearly labeled
  simulated output. Never implies actual profits. Useful for training,
  evaluation, and system verification.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Demo, Replay, Historical, Simulation, Training, Swing-Trading]
    related_skills: [backtest-strategy, onboard-account, configure-strategy]
    mode: PAPER
---

# Demo / Replay Mode — PAPER MODE

**This skill is loaded ONLY by the paper trading agent. Replay and demo
run on historical data — not applicable to the live agent.**

**Per PRD (AR-F16): "Demonstrate complete lifecycle with clearly labeled
historical or simulated output."**

**Per user journey J5: "Play realistic scan and approval → submit paper order
→ show broker paper IDs/status → optionally replay separately labeled
historical market for end-to-end outcomes → show marked-to-market simulated
metrics. Never imply actual profits."**

## Purpose

Demo/replay mode lets you:
1. **Learn the system**: Walk through every step without risk.
2. **Evaluate strategies**: See how the strategy would have performed on
   specific historical dates.
3. **Train new users**: Demonstrate the full workflow with real market data.
4. **Verify the pipeline**: Confirm all skills work correctly end-to-end.
5. **Present to stakeholders**: Show the system in action with real examples.

## What Demo/Replay Is NOT

- It is NOT a backtest (that's `backtest-strategy` for systematic evaluation).
- It is NOT paper trading (that's real-time with the paper broker).
- It is NOT a prediction of future performance.
- It is NOT evidence that the strategy works (it uses cherry-picked or
  random historical dates — either way, it's illustrative, not statistical).

## Replay Configuration

```
replay_config:
  # Identification
  replay_id: unique identifier
  mode: DEMO  # Always clearly labeled
  
  # Time window
  replay_date: the historical date to simulate (e.g., "2025-06-15")
  replay_speed: STEP_BY_STEP | CONTINUOUS
  
  # What to replay
  pipeline_steps:
    - morning_briefing: true
    - assess_regime: true
    - scan_market: true
    - evaluate_setup: true (for top N candidates)
    - analyze_catalysts: true
    - risk_sizing: true
    - draft_trade_plan: true
    - approve_trade: SIMULATED (auto-approve for demo)
    - execute_entry: SIMULATED (no real broker call)
    - manage_position: true (using subsequent historical data)
    - end_of_day_review: true
    
  # Strategy version
  strategy_version: CONFIG.md version to use
  
  # Account simulation
  simulated_equity: $100,000 (or configured amount)
  simulated_positions: [] (start empty, or pre-load)
```

## Step 1 — Select the Replay Date

### Options:

**Specific date**: User chooses a date to replay.
- "Show me what would have happened on March 15, 2025."
- Good for investigating specific market events.

**Random date**: System selects a random past trading day.
- Better for unbiased evaluation.
- Avoids cherry-picking favorable dates.

**Regime-specific**: Select a date from a specific regime.
- "Show me a RISK_OFF day" — replay a high-VIX, declining market day.
- "Show me a RISK_ON breakout day" — replay a strong uptrending day.
- Useful for seeing how the system behaves in different conditions.

### Historical data requirements:

All skills need historical data AS OF the replay date:
- Use `get_historical_data` (momentum-mcp) or `get_stock_bars` (broker).
- Point-in-time: only use data that was available on the replay date
  (no future information leak).
- Technical indicators must be calculated from data available on that date.

## Step 2 — Run the Pipeline

### Morning briefing (replay version):

Using the replay date's pre-market data:
1. What was the overnight context? (prior day's close, futures indication)
2. What was the market regime? (SPY/QQQ trend, VIX, breadth)
3. Were there any positions? (if simulated portfolio has holdings)

**Label**: `[DEMO REPLAY — {date}] Morning Briefing`

### Scan market:

Run the scan strategies using the replay date's data:
1. Which stocks met the scan criteria on this date?
2. Score and rank them as scan-market would.
3. Present the top candidates.

### Evaluate and plan:

For the top 1-3 candidates:
1. Run evaluate-setup with historical technicals.
2. Run analyze-catalysts with historical news/earnings.
3. Run risk-sizing with the simulated account.
4. Draft a trade plan with specific entry/stop/target levels.

### Simulated execution:

Since this is replay, the "execution" is simulated:
1. Show what the bracket order would have looked like.
2. Assume the entry fills at the planned price (for limit orders, check
   if the stock actually traded at that price on the replay date).
3. Show the "fill confirmation" with historical data.

### Forward simulation:

Using subsequent historical data (the days after the replay date):
1. Track the simulated position against actual price history.
2. Did the stop get hit? On which day? At what price?
3. Did the target get hit?
4. What was the actual R-multiple?
5. How did the trailing stop methodology perform?

## Step 3 — Present Results

### Clear labeling:

EVERY piece of output in demo/replay mode must be labeled:

```
╔══════════════════════════════════════════════════╗
║  📼 DEMO REPLAY — NOT REAL TRADING              ║
║  Replay date: March 15, 2025                     ║
║  Strategy: v0.2.0                                ║
║  Simulated equity: $100,000                      ║
╚══════════════════════════════════════════════════╝
```

### Result presentation:

```
replay_results:
  replay_date: the start date
  regime_on_date: what the regime was
  
  scans:
    candidates_found: count
    top_candidates: list with scores
    
  trades_simulated:
    entries: list with entry details
    outcomes:
      - symbol: AAPL
        entry_date: replay date
        entry_price: $196.20
        stop_price: $190.00
        target_price: $208.00
        outcome: STOP_HIT | TARGET_HIT | TIME_STOP | STILL_OPEN
        exit_date: when the outcome occurred
        exit_price: actual historical price
        r_multiple: calculated
        holding_days: count
        
  portfolio_simulation:
    starting_equity: $100,000
    ending_equity: after all simulated trades resolved
    return: percentage
    
  ⚠️ DISCLAIMER:
  "These results are based on historical data replay and do NOT
   represent actual trading results. Past performance does not
   guarantee future results. Simulated results have inherent
   limitations including hindsight bias."
```

## Multi-Day Replay

### Full week replay:

Replay an entire trading week (Monday through Friday):
1. Monday: morning briefing, scans, entries.
2. Tuesday-Thursday: position management, trailing stops, new scans.
3. Friday: end-of-week review, weekend carry risk.
4. Show the week's total R and equity curve.

### Full month replay:

Replay a trading month to see the system's behavior pattern:
1. Weekly summaries.
2. Regime changes during the month.
3. Total trades, win rate, expectancy.
4. How the strategy adapted to changing conditions.

## Replay for Strategy Comparison

Use replay to compare strategy variants:
1. Replay the same date with different CONFIG.md settings.
2. Compare outcomes: did the tighter stop get hit while the wider one survived?
3. Did the higher volume threshold filter out a winner?
4. This is informal comparison, not rigorous backtesting.

## Integration with Paper Trading

After a replay, if the user likes what they see:
- "This VCP setup on AAPL looked promising. Is AAPL showing a similar
  setup today?"
- Transition from replay analysis to real-time evaluation.
- The replay provides pattern recognition training; live analysis
  provides actionable current data.

## Pitfalls

- **Hindsight bias**: Knowing the outcome makes setups look obvious
  in retrospect. The replay should emphasize what was KNOWN at the
  time, not what happened after.
- **Cherry-picking**: Replaying only winning days creates a false sense
  of confidence. Use random date selection for honest evaluation.
- **Confusing demo with real trading**: ALWAYS label demo output. Never
  present simulated results as actual performance.
- **Over-optimizing from replay**: Adjusting parameters to fit a specific
  replay date is overfitting. Use `backtest-strategy` for proper evaluation.

## Verification

- All demo output is clearly labeled as simulated / historical replay.
- No future information is used in replay decisions (point-in-time only).
- Disclaimer about historical limitations is included in results.
- Simulated fills use realistic prices (not best-case assumptions).
- Multi-day replays include the full daily workflow (not just entries).
- Demo results are NOT stored as actual performance data.
- Transition to live analysis is clearly marked as a context switch.
