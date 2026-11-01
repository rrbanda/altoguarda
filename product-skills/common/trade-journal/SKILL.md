---
name: trade-journal
description: >
  Record, review, and learn from every trade. Maintains a structured journal
  of entry thesis, execution, outcome, and lessons. Supports post-trade
  review, pattern recognition across trades, and strategy refinement.
  Uses broker adapter for fill data and momentum-mcp for chart snapshots.
  Persistent across sessions via Hermes memory.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Journal, Review, Learning, Swing-Trading]
    related_skills: [explain-performance, draft-trade-plan, manage-position, tax-tracking]
---

# Trade Journal

**Re-entry wait period (`REENTRY_WAIT_DAYS`) and review schedule parameters
are in `references/CONFIG.md`.**

The journal is where learning happens. Every trade — win or loss — carries
information about the strategy, the market, and your execution. Without a
journal, you repeat mistakes indefinitely.

## When to Journal

| Event | Journal action |
|-------|---------------|
| Trade plan approved and entry order submitted | Create entry record |
| Entry fill received | Update with fill details |
| Stop or target modified | Log the modification and reasoning |
| Partial exit | Log the exit and updated position |
| Full exit (any reason) | Complete the trade record with post-trade review |
| Weekly review (Friday/weekend) | Review all trades from the week |
| Monthly review (end of month) | Aggregate analysis and strategy assessment |

## Entry Record — At Time of Entry

When a trade plan is approved and the entry order is submitted, record:

```
journal_entry:
  trade_id: unique identifier
  date_planned: when the plan was drafted
  date_entered: when the entry order was submitted

  setup:
    symbol: TICKER
    setup_type: PULLBACK | VCP | BREAKOUT | PEAD
    market_regime: regime at time of entry
    thesis: >
      Two to three sentences describing WHY this trade was taken.
      What pattern was present? What evidence supported the entry?
      Example: "AAPL pulled back to the rising 21 EMA after a 15%
      advance from the October low. Volume dried up on the pullback
      to 45% of average. Weekly trend is Stage 2 with ordered EMA
      stack. RS vs SPY is positive. Entering on a limit at the 21 EMA."

    entry_price: planned price
    stop_price: planned price
    target_price: planned price
    position_size: shares
    risk_amount: dollars at risk
    risk_pct_of_equity: percentage
    risk_reward_ratio: decimal

  pre_trade_checklist:
    regime_confirmed: true/false
    setup_quality: A+ | A | B
    catalyst_check: POSITIVE | NEUTRAL
    earnings_clear: true/false (>3 days)
    portfolio_heat_ok: true/false
    buying_power_ok: true/false

  emotional_state:
    confidence_level: 1-10
    fomo_present: true/false
    revenge_trade: true/false
    notes: "Felt good about this setup. No emotional pressure."
```

### Why record emotional state?

Over time, you'll find patterns: trades entered at confidence 9-10 may
actually perform worse than confidence 7 (overconfidence leads to sloppy
risk management). Trades entered as revenge after a loss are almost always
losers. This data is only useful if recorded honestly.

## Exit Record — When Trade Closes

After the trade is fully closed, update the journal:

```
  execution:
    fill_price_entry: actual fill (from broker)
    fill_price_exit: actual fill (from broker)
    slippage_entry: planned vs actual in cents
    slippage_exit: planned vs actual in cents
    fees: total commissions and SEC fees

  outcome:
    gross_pnl: dollars
    net_pnl: dollars (after fees)
    r_multiple: decimal
    holding_days: count
    exit_reason: STOP | TARGET | TIME_STOP | TRAILING_STOP | DISCRETIONARY | EARNINGS
    exit_details: "Stopped out at $174.20 on a gap down. Planned stop was $174.00."

  execution_quality:
    entry_timing: GOOD | OK | POOR
    entry_notes: "Filled within 10 cents of plan. Good."
    exit_timing: GOOD | OK | POOR
    exit_notes: "Stop triggered as planned. No intervention needed."
    position_management: FOLLOWED_PLAN | DEVIATED
    deviation_notes: "Trailed stop too early on Day 3. Should have waited for 1R."
```

## Post-Trade Review — The Learning Step

This is the most important part. After every trade, answer these questions:

### For winning trades (+R)

1. **Did the thesis play out as expected?** Or did the stock go up for a
   different reason than anticipated?
2. **Did I capture enough of the move?** Look at the MFE (max favorable
   excursion). If MFE was 4R but I exited at 1.5R, I'm leaving money on
   the table consistently.
3. **Was the entry timing optimal?** Could I have gotten a better fill
   with a different order type or timing?
4. **Would I take this trade again?** If the same setup appeared tomorrow,
   would I trade it the same way?

### For losing trades (-R)

1. **Was the thesis wrong, or was the execution wrong?**
   - Thesis wrong: The pattern was not what I thought it was. The market
     turned against me. The catalyst didn't materialize.
   - Execution wrong: The thesis was right but I entered too early, sized
     too big, or placed the stop incorrectly.
2. **Did I follow the plan?** If I moved my stop, exited early, or deviated
   from the plan, was that helpful or harmful?
3. **Was this a good loss?** A loss where I followed the plan, risked what
   I intended, and exited at my stop is a GOOD loss. The strategy will
   produce losses. The question is whether the losses are controlled.
4. **Was there a warning sign I ignored?** Heavy volume selling before the
   stop, regime change, negative catalyst — did I see these and choose
   to hold anyway?

### Post-trade review record

```
  review:
    thesis_accuracy: CORRECT | PARTIALLY_CORRECT | WRONG
    thesis_notes: "The pullback setup was valid but the broader market
                   sold off on the Fed announcement, taking everything down."

    execution_assessment: FOLLOWED_PLAN | MINOR_DEVIATION | MAJOR_DEVIATION
    deviation_impact: "Trailed stop one day too early, exited at +0.8R
                       instead of what would have been +1.5R."

    lesson_learned: >
      "In RISK_MODERATE regime, give pullback trades more room. The
      swing-low trail is better than breakeven trail in volatile markets."

    would_repeat: YES | YES_WITH_CHANGES | NO
    changes_if_repeated: "Enter at 21 EMA instead of 10 EMA. Use swing-low
                          trail instead of breakeven after 1R."

    category: GOOD_WIN | LUCKY_WIN | GOOD_LOSS | BAD_LOSS | BREAKEVEN
```

**Category definitions:**
- **GOOD_WIN**: Thesis was right, execution was clean, outcome reflected edge.
- **LUCKY_WIN**: Won but for wrong reasons (thesis was wrong, got bailed out).
- **GOOD_LOSS**: Thesis was reasonable, loss was controlled within plan.
- **BAD_LOSS**: Deviated from plan, oversized, ignored warning signs.
- **BREAKEVEN**: Small win or loss, no strong signal either way.

Over time, you want more GOOD_WINs and GOOD_LOSSes, fewer LUCKY_WINs and
BAD_LOSSes. LUCKY_WINs are actually dangerous because they reinforce bad habits.

## Weekly Review Process

Every Friday afternoon or weekend, review the week:

1. **List all trades this week** with R-multiples and categories
2. **Net R for the week**: Sum of all R-multiples
3. **Pattern check**: Are the same mistakes repeating?
4. **Regime adherence**: Did I follow the regime rules? Did I trade
   fewer positions in RISK_CAUTIOUS as required?
5. **Emotional audit**: Were any trades driven by FOMO, revenge, or boredom?
6. **What went well**: Identify what you did RIGHT (reinforce good behavior)
7. **What to improve**: ONE specific improvement for next week (not five)

```
weekly_review:
  week_ending: date
  trades_taken: N
  trades_won: N
  trades_lost: N
  net_r_multiple: +/-X.XR
  best_trade: SYMBOL +X.XR (what made it good)
  worst_trade: SYMBOL -X.XR (what went wrong)
  regime_adherence: GOOD | NEEDS_WORK
  emotional_discipline: GOOD | NEEDS_WORK
  one_improvement: "specific actionable change for next week"
```

## Monthly Review Process

At the end of each month, run a deeper analysis:

1. **Run explain-performance** for the full month
2. **Compare to benchmark**: Did I beat SPY this month? YTD?
3. **By setup type**: Which setups made money? Which lost?
4. **Win rate trend**: Is it improving, stable, or declining?
5. **Expectancy trend**: Plot expectancy over rolling 20-trade windows
6. **Drawdown check**: What was the max drawdown this month?
7. **Strategy adjustments**: Based on the data, should I:
   - Drop a setup type that's consistently losing?
   - Increase size on a setup type that's consistently winning?
   - Adjust stop methodology?
   - Change the regime filter thresholds?

```
monthly_review:
  month: YYYY-MM
  total_return: percentage and dollars
  benchmark_return: SPY same period
  alpha: difference
  total_trades: N
  expectancy: X.XR
  profit_factor: X.XX
  max_drawdown: X.X%
  best_setup_type: type and expectancy
  worst_setup_type: type and expectancy
  strategy_adjustment: description or "none — continue as is"
  goals_next_month: specific targets
```

## Persistence and Storage

Journal entries should be stored in a durable format:
- Hermes memory for cross-session recall
- Structured data file (JSON or YAML) in the project for version control
- One file per month or per trade for easy review

The journal should be searchable: "Show me all VCP trades from Q3" or
"What was my win rate in RISK_CAUTIOUS regime?"

## Pitfalls

- **Skipping losing trades**: The temptation to not journal losses is strong.
  Losses contain the most valuable information. Journal them immediately.
- **Over-detailing wins**: Spending 30 minutes writing about a great trade
  but 2 minutes on a loss is backwards. Give losses more attention.
- **Generic lessons**: "I should be more disciplined" is not actionable.
  "I should wait for volume to dry up below 50% of average before entering
  pullback trades" IS actionable and testable.
- **Not reviewing**: A journal that's never read is just busywork. The weekly
  and monthly reviews are where the value is extracted.
- **Changing too many things**: After a bad week, the temptation is to change
  everything. Change ONE thing per week. Measure the impact. Then adjust again.

## Verification

- Every closed trade has a journal entry with all fields populated.
- Post-trade review was completed within 1 trading day of exit.
- R-multiple in the journal matches broker-confirmed fill data.
- Weekly reviews were completed for every active trading week.
- Lessons learned are specific and actionable (not generic platitudes).
- Emotional state was recorded honestly, not retroactively adjusted.
