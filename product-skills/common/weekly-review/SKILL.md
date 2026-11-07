---
name: weekly-review
description: >
  Structured weekly process covering net R for the week, weekend carry risk,
  regime outlook, strategy adherence review, and one specific improvement
  to focus on next week. Runs Saturday morning.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Review, Weekly, Performance, Swing-Trading]
    related_skills: [end-of-day-review, trade-journal, explain-performance, assess-market-regime]
    blueprint:
      schedule: "0 14 * * 6"
      deliver: origin
      prompt: "Run the weekly trading review."
---

# Weekly Review

**Every Saturday morning. Step back from the daily grind, assess the
week's performance, check strategy adherence, and identify ONE thing
to improve. This is where systematic improvement happens.**

## Section 1 — Weekly Performance Summary

### 1a. Aggregate the daily P&L logs

Pull daily P&L entries from Hermes memory (`daily_pnl:<date>`) for
Monday through Friday of this week.

Calculate:
```
weekly_performance:
  period: Monday [date] – Friday [date]
  
  portfolio:
    starting_equity: Monday open
    ending_equity: Friday close
    weekly_return_pct: ((end - start) / start) × 100
    weekly_return_dollar: end - start
    
  trades_closed:
    total: count
    winners: count
    losers: count
    breakeven: count
    win_rate: winners / total
    
  r_multiples:
    total_r: sum of R-multiples for closed trades
    average_r: total_r / count
    best_trade: symbol and R
    worst_trade: symbol and R
    
  benchmark:
    spy_weekly_return: S&P 500 weekly %
    relative_performance: portfolio % - SPY %
```

### 1b. Context and interpretation

- Was this a positive or negative R week?
- Is the weekly R consistent with the strategy's expected distribution?
- Were the wins due to good process or luck?
- Were the losses due to bad process or market conditions?

## Section 2 — Weekend Carry Risk Assessment

### 2a. Open positions

List all positions held over the weekend:

| Symbol | Entry | Current | Unrealized % | Stop | Risk $ | Days held |
|--------|-------|---------|-------------|------|--------|-----------|

### 2b. Weekend risk factors

For each held position:
- **Earnings**: Does the company report Monday pre-market?
  Check earnings calendar via momentum-mcp or Equibles.
- **News risk**: Any pending catalysts (FDA decision, merger vote,
  regulatory ruling)?
- **Geopolitical**: Are there known weekend events (elections, OPEC
  meetings, central bank decisions)?
- **Market structure**: Is there an FOMC meeting next week? Options
  expiration?

### 2c. Weekend risk decision

For each position:
- **HOLD**: No unusual risk factors. Normal weekend carry.
- **TIGHT STOP**: Raise stop closer to current price to limit gap risk.
  (Note: stop adjustments must wait for Monday open.)
- **PLAN TO EXIT MONDAY**: Elevated risk — plan to exit at Monday open.
  (Prepare the exit order for market open.)

Aggregate weekend portfolio heat and compare to the regime limit.

## Section 3 — Market Regime Outlook

### 3a. Current regime assessment

Re-run the `assess-market-regime` analysis using Friday's close data:
- SPY/QQQ trend and EMA stack
- Market breadth (% above 200MA, advance/decline)
- VIX level and trend
- Sector rotation signals

### 3b. Regime change detection

Compare this week's regime to last week's:
- Same regime → stability, continue current strategy.
- Upgraded (e.g., CAUTIOUS → MODERATE) → can increase exposure.
- Downgraded (e.g., MODERATE → CAUTIOUS) → reduce exposure, tighten stops.

### 3c. Next week outlook

Based on the regime and calendar:
- What type of trading environment do you expect?
- Which scan strategies should be prioritized?
- Should exposure be increased, maintained, or reduced?

## Section 4 — Strategy Adherence Review

This is the honest self-assessment section. Go through each trade from
the week and check adherence to the rules.

### 4a. Entry adherence

For each trade entered this week:
- Did it come from a scan-market → evaluate-setup → draft-trade-plan pipeline?
- Did it meet the minimum R:R ratio (`RR_MINIMUM` from CONFIG.md)?
- Was the position sized correctly per risk-sizing?
- Was it in a stock that met all universe filters?
- Was the entry within the buy zone (not chasing)?
- Was there explicit human approval?

| Trade | Scanned? | Evaluated? | R:R met? | Sized correctly? | Approved? | Adherent? |
|-------|----------|-----------|----------|-----------------|-----------|-----------|

### 4b. Exit adherence

For each trade exited this week:
- Was the exit at the planned stop, target, or a documented discretionary reason?
- Were there any premature exits (selling before stop was hit due to fear)?
- Were there any late exits (holding past the stop hoping for recovery)?
- Were time stops honored?

### 4c. Risk management adherence

- Did portfolio heat stay within regime limits at all times?
- Were position concentration limits respected?
- Were earnings blackout rules followed?
- Were all positions protected by stop-loss orders at all times?

### 4d. Adherence score

Count the number of adherent decisions vs total decisions:
- Adherence rate = adherent / total × 100%
- Target: >90% adherence.
- Below 80%: flag for immediate attention — process breakdown.

### 4e. Identify deviations

For each non-adherent decision:
- What happened?
- Why did the deviation occur?
- What was the outcome (profitable or not)?
- NOTE: a profitable deviation is still a deviation. Profitable rule
  breaks reinforce bad habits.

## Section 5 — One Improvement Focus

**Pick ONE specific, actionable improvement for next week. Not two, not
five. ONE.**

### Process:
1. Review the adherence deviations.
2. Review the trade outcomes.
3. Identify the single highest-impact improvement.
4. State it as a specific, measurable behavior change.

### Examples:
- ❌ "Trade better" (too vague)
- ❌ "Be more patient" (not measurable)
- ✅ "Wait for volume confirmation before entering VCP breakouts —
  this week I entered 2 breakouts on below-average volume and both
  failed."
- ✅ "Reduce position size on pullback entries to 0.75% risk instead
  of 1% — my pullback win rate (30%) is below my breakout win rate
  (55%)."
- ✅ "Set a reminder to check protective orders after every entry —
  I forgot to verify stops on Tuesday."

### Track it:
Store the improvement focus in Hermes memory:
```
weekly_improvement:
  week: date range
  focus: "specific improvement statement"
  reason: "why this was chosen"
  success_criteria: "how to measure if this was followed"
```

Next week's review will check: was this improvement followed?

## Section 6 — Review of Last Week's Improvement

Check last week's improvement focus:
- Was it followed?
- Did it have the expected impact?
- Does it need to continue or is the habit formed?
- If it was ignored, WHY? (Forgot? Disagreed? No opportunity?)

## Output Format

```
weekly_review:
  week: Monday [date] – Friday [date]
  
  performance:
    total_r: sum
    trades: closed count
    win_rate: percentage
    weekly_return: percentage
    vs_spy: relative %
    
  weekend_risk:
    positions_held: count
    highest_risk_position: symbol and reason
    risk_level: NORMAL | ELEVATED | HIGH
    
  regime:
    current: RISK_ON | MODERATE | CAUTIOUS | OFF
    change_from_last_week: SAME | UPGRADED | DOWNGRADED
    next_week_outlook: brief
    
  adherence:
    rate: percentage
    deviations: count and brief descriptions
    
  improvement:
    this_week: statement
    last_week_followed: yes/no
    
  action_items:
    - list of specific items for next week
```

Persist to Hermes memory as `weekly_review:<date>`.

## Persistence / Writeback

Do not call `curl`, the terminal tool, or `execute_code` to POST this
review or an alert. End the reply with the fences below and nothing after
the briefing fence. `publish-briefings.py` POSTs them. `targetDate` is the
Saturday of the week being reviewed.

```alerts
[
  {
    "severity": "WARNING",
    "category": "RISK",
    "title": "Elevated Weekend Risk",
    "message": "What can gap through a stop before Monday."
  }
]
```

Omit the alerts fence when weekend risk is ordinary.

```briefing
{
  "type": "WEEKLY",
  "targetDate": "2026-11-07",
  "regime": "current regime",
  "summary": "One-sentence weekly summary",
  "sections": [
    {"title": "Weekly Performance", "content": "Net R, wins, losses, and return.", "status": "OK"},
    {"title": "Weekend Carry Risk", "content": "Open positions and gap risk.", "status": "OK"},
    {"title": "Regime Outlook", "content": "Whether Monday allows new buys.", "status": "OK"},
    {"title": "Strategy Adherence", "content": "Rule adherence and the deviations.", "status": "OK"},
    {"title": "Improvement Focus", "content": "One process fix for next week.", "status": "OK"}
  ],
  "actionItems": ["Check last week's one fix."]
}
```

## Verification

- All daily P&L logs for the week are aggregated.
- Every closed trade has an R-multiple calculated.
- Weekend carry risk assessed for each held position.
- Market regime assessment is current (using Friday close data).
- Every trade entered and exited this week is checked for adherence.
- Exactly ONE improvement focus is identified (not zero, not multiple).
- Last week's improvement focus is reviewed.
- The reply ends with one `briefing` fence of type WEEKLY and no terminal or curl call.
