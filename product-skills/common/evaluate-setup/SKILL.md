---
name: evaluate-setup
description: >
  Deep-evaluate a swing-trade candidate from the scan-market watchlist.
  Performs multi-timeframe analysis, pattern recognition, volume structure
  assessment, and relative strength scoring. Produces a GO / NO_GO / WAIT
  verdict with specific entry, stop, and target levels. Uses momentum-mcp
  technicals, broker data, and Equibles/Finviz fundamentals.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Technical-Analysis, Setup-Evaluation, Swing-Trading]
    related_skills: [scan-market, draft-trade-plan, risk-sizing, analyze-catalysts]
---

# Evaluate Setup

Take a candidate from scan-market and determine whether it is actionable NOW,
with exact levels. This is the detailed due-diligence step between "interesting"
and "tradeable."

## Prerequisites

- A candidate symbol and setup type from scan-market.
- Market regime assessment is current (from assess-market-regime).
- If regime is RISK_OFF, verdict is automatic NO_GO.

## Step 1 — Multi-Timeframe Analysis

Evaluate THREE timeframes. All three must agree for a GO verdict.

### Weekly chart (trend context)

Call `get_historical_data` (momentum-mcp) for 104 weekly bars (2 years).
Call `analyze_technicals` on the weekly timeframe.

Assess:
- **Stage analysis** (Stan Weinstein): Which stage is the stock in?
  - Stage 1 (basing): Not yet ready. WAIT.
  - Stage 2 (advancing): This is where you want to buy. GO if daily confirms.
  - Stage 3 (topping): Distribution signs. NO_GO for new longs.
  - Stage 4 (declining): Downtrend. NO_GO.
- **Weekly trend**: Price above rising 10-week and 30-week MA (≈ 50 and 150 day).
- **Weekly RS line**: Rising relative to SPY on a weekly basis.
- **Weekly volume pattern**: Are up weeks on higher volume than down weeks?
  This indicates institutional accumulation.

### Daily chart (setup timing)

Call `get_historical_data` for 120 daily bars.
Call `analyze_technicals` on the daily timeframe.
Call `generate_chart` (momentum-mcp) for visual verification.

Assess the specific pattern:

#### Pattern: Trend Pullback

A stock in a daily uptrend has pulled back to a defined support level.

**Criteria for GO:**
- Price is within 1-5% of the 21 EMA or 50 SMA (touching or just above)
- The pullback consists of 3-8 candles (not 1-day V-bounce, not 15+ day decline)
- Volume has declined during the pullback (ideally 40-60% of average on down days)
- RSI(14) is between 35 and 55 (pulled back but not broken)
- Prior uptrend showed at least 2 higher swing highs and higher swing lows
- The 21 EMA is still rising (not flattening or curling down)
- A prior swing low exists below as a clear stop level

**Criteria for NO_GO:**
- Pullback sliced through the 50 SMA on heavy volume (institutional selling)
- RSI broke below 30 (momentum lost)
- The 21 EMA has flattened or turned down
- No clear support level within 5% below current price (stop too wide)

#### Pattern: Volatility Contraction (VCP)

Successive tightenings in price range within a base, indicating supply absorption.
Based on Mark Minervini's SEPA methodology (Trade Like a Stock Market Wizard, 2013).

**Algorithmic implementation:** See
[`docs/01-trading/vcp-detection-algorithm.md`](../../../docs/01-trading/vcp-detection-algorithm.md)
for the mechanical VCP detection pipeline (SEPA gate, base detection,
contraction extraction, taper validation, volume confirmation, pivot
identification). The algorithm produces GO/WAIT/NO_GO with quality grades.
Use it as the primary screen; the criteria below describe what it checks.

**Prerequisite: Full 8-point SEPA Trend Template must pass FIRST.** A VCP in a stock
that doesn't meet the trend template is not a valid setup.

1. Current price is above the 150-day (30-week) moving average
2. Current price is above the 200-day (40-week) moving average
3. The 150-day moving average is above the 200-day moving average
4. The 200-day moving average has been trending up for at least 1 month (ideally 4-5 months)
5. The 50-day moving average is above both the 150-day and 200-day moving averages
6. Current price is above the 50-day moving average
7. Current price is at least 25-30% above the 52-week low (leaders are often 100%+ above it)
8. Current price is within 25% of the 52-week high (ideally within 10-15%)

Additionally, Relative Strength (RS) rating should be above 70, ideally 80-90+.

**VCP-specific criteria for GO:**
- 2-4 contractions visible, each PROGRESSIVELY SHALLOWER than the last.
  Typical progression: T1 ~25%, T2 ~12%, T3 ~5%, T4 ~2%. Each contraction
  is roughly 40-60% the depth of the previous one (taper ratio).
- Volume dries up dramatically through the base, especially in the final
  contraction. The last few days before the pivot should show extremely low
  volume — so low it looks like a trading halt or holiday.
- Price is within 3% of the pivot (breakout level = highest point of the
  final contraction)
- The base is 3-8 weeks old (too short = not enough consolidation, too long
  = dead money)
- The prior uptrend into the base was 20%+ in under 8 weeks (strong demand
  before base formed)
- Breakout volume requirement: the breakout candle should show volume at
  100-300% of the 50-day average volume — confirming institutional demand

**Criteria for NO_GO:**
- Price has undercut the prior contraction low (pattern failed)
- Volume surges on down days within the base (distribution, not absorption)
- The base is too deep (first contraction > 35% from high to low = too much damage)
- More than 4 contractions without a breakout = pattern is stale, momentum fading
- Uneven taper (third contraction deeper than second = sellers returning)
- Does not pass all 8 SEPA trend template criteria

#### Pattern: Breakout from Base

Price breaking above a defined resistance level.

**Criteria for GO (only evaluate AFTER breakout candle closes):**
- Breakout candle closes in the upper 25% of its range (strong close)
- Volume on breakout day is > 1.5× the 50-day average (conviction)
- Price clears the resistance level by > 1% (not a fake-out wick)
- The base was 3+ weeks of consolidation (meaningful resistance)
- The prior trend was up (breakout from uptrend continuation, not bottom reversal)

**Criteria for NO_GO:**
- Breakout candle reversed and closed below resistance (failed breakout)
- Volume was below average on the breakout (no conviction)
- Price gapped up but filled the gap same day (exhaustion gap)
- Extended breakout: already 5%+ above the pivot level (chasing, bad R:R)

#### Pattern: Post-Earnings Drift (PEAD)

Re-entry after an earnings gap-up, once the initial volatility settles.

**Criteria for GO:**
- Earnings gap-up of 5%+ occurred 5-15 days ago
- The gap has NOT been fully filled (gap is intact)
- Price is consolidating or pulling back on declining volume
- EPS beat by 10%+ AND revenue beat expectations
- Price is near the bottom of the post-earnings range (buying the dip in winners)

**Criteria for NO_GO:**
- Gap has been fully filled (the market rejected the reaction)
- More than 20 days since earnings (drift effect has likely played out)
- Company lowered forward guidance despite the beat (negative catalyst overrides)

### Intraday chart (entry precision — optional)

For timing entries on a daily setup, glance at the 60-minute chart:
- Is there intraday support near the daily level?
- Is volume picking up as price approaches the entry zone?
- Is there a higher low forming on the intraday chart?

This is optional refinement, not a requirement. Daily-timeframe setups do not
need intraday confirmation to be valid.

## Step 2 — Volume Structure Deep-Dive

Volume tells you what institutions are doing. Call `get_historical_data` for
60 daily bars and analyze volume patterns:

### Accumulation vs Distribution

Count the last 20 trading days:
- **Up days on above-average volume**: Institutions buying. Score +1 each.
- **Down days on above-average volume**: Institutions selling. Score -1 each.
- **Up days on below-average volume**: Weak buying. Score 0.
- **Down days on below-average volume**: Normal pullback. Score +0.5.

**Net accumulation score interpretation:**
- Score > +5: Strong accumulation. GO signal reinforced.
- Score 0 to +5: Neutral to mild accumulation. Acceptable.
- Score < 0: Distribution. NO_GO unless other factors are very strong.

### Volume signature at key levels

- Volume spike at support = buyers defending the level. Bullish.
- Volume spike at resistance = sellers overwhelming buyers. Bearish unless
  price closes above resistance (then it's breakout volume).
- Volume drying up at resistance = sellers exhausted. Bullish precursor to breakout.

## Step 3 — Relative Strength Assessment

Use `scan_compare` (momentum-mcp) to compare the candidate vs SPY and vs
its sector ETF over 1-month, 3-month, and 6-month windows.

| Timeframe | Outperforming SPY? | Outperforming sector? | Interpretation |
|-----------|--------------------|-----------------------|----------------|
| 1 month | Yes | Yes | Strong. Leading on all fronts. |
| 1 month | Yes | No | Riding sector strength, not individual. Acceptable. |
| 1 month | No | Yes | Sector dragging it down. Could turn. WAIT. |
| 1 month | No | No | Lagging. NO_GO unless pattern is pristine. |

**Ideal candidate**: Outperforming SPY AND sector over 3+ months.
The RS line (stock price / SPY price) should be rising — confirm visually on chart.

## Step 4 — Determine Exact Levels

### Entry level

| Setup type | Entry method |
|------------|-------------|
| Pullback | Limit buy at 21 EMA or identifiable support. Or buy-stop above the first green candle after the pullback stabilizes. |
| VCP | Buy-stop 0.10-0.25 above the pivot point (high of the last contraction). |
| Breakout | If already broken out, limit buy on a pullback to the breakout level. If not yet broken, buy-stop above resistance. |
| PEAD | Limit buy at the pullback low within the post-earnings range. |

### Stop-loss level

The stop goes where the setup thesis is INVALIDATED. Not arbitrary — structural.

| Setup type | Stop placement |
|------------|---------------|
| Pullback | Below the most recent swing low or below the 50 SMA, whichever is closer. Typically 3-7% below entry. |
| VCP | Below the low of the last contraction (the tightest one). Typically 4-8% below pivot. |
| Breakout | Below the breakout level (former resistance). Typically 3-5% below entry. If it can't hold above resistance, the breakout failed. |
| PEAD | Below the pre-earnings close (if gap fills, thesis is dead). |

**Maximum allowed stop distance: `STOP_MAX_PCT` from entry (see CONFIG.md).**
If the logical stop is wider than this threshold, the position size must be
reduced (see risk-sizing) or the trade skipped.

### Target level

Use the FIRST resistance level as the initial target. Don't assume the best case.

- **Pullback**: Prior swing high is the first target. Second target: measured
  move (height of prior leg added to pullback low).
- **VCP**: 1.5× the base depth added to the pivot. Example: base from 100 to 85
  (15% depth), target = pivot + 15% × 1.5 = pivot + 22.5%.
- **Breakout**: Measured move = base width added to breakout level.
- **PEAD**: Prior high or analyst price target, whichever is lower.

### Risk/Reward ratio

Calculate R:R = (target - entry) / (entry - stop).

Thresholds are in CONFIG.md (`RR_MINIMUM`, `RR_MARGINAL`, etc.). Defaults:

| R:R | Verdict |
|-----|---------|
| < `RR_MARGINAL` | NO_GO. Risk is not justified. |
| `RR_MARGINAL` to `RR_MINIMUM` | Marginal. Only in RISK_ON regime with A+ pattern quality. |
| `RR_MINIMUM` to `RR_EXCELLENT` | Good. Standard swing trade. |
| > `RR_EXCELLENT` | Excellent. Prioritize this setup. |

## Step 5 — Final Verdict

### GO (actionable)
- Weekly trend is Stage 2 up
- Daily pattern matches one of the defined setups and passes all criteria
- Multi-timeframe alignment (weekly up, daily setup, no conflicting signals)
- Volume confirms (accumulation pattern, volume drying up on pullback)
- Relative strength is positive vs SPY
- R:R is ≥ 2:1
- No earnings within 3 trading days
- No known negative catalysts (check with analyze-catalysts)

### WAIT (interesting but not yet)
- Pattern is forming but not complete (VCP needs one more contraction)
- Pullback hasn't reached the support level yet (price still falling)
- Volume hasn't dried up enough (still active selling)
- Add to watchlist with alert levels

### NO_GO (skip)
- Failed any disqualification criteria
- R:R below 1.5:1
- Distribution volume pattern
- Weekly trend is Stage 3 or 4
- Earnings imminent
- Market regime is RISK_OFF

## Output Format

```
symbol: TICKER
verdict: GO | WAIT | NO_GO
setup_type: PULLBACK | VCP | BREAKOUT | PEAD
weekly_stage: 1 | 2 | 3 | 4
daily_pattern_quality: A+ | A | B | C
entry_level: exact price
entry_method: LIMIT | BUY_STOP
stop_level: exact price
stop_distance_pct: percentage
target_level: exact price
risk_reward_ratio: decimal
volume_assessment: ACCUMULATION | NEUTRAL | DISTRIBUTION
relative_strength_vs_spy: 1m/3m figures
accumulation_score: number
regime_at_evaluation: from assess-market-regime
next_earnings_date: date or UNKNOWN
key_risk: primary concern with this setup
invalidation: what would make this setup fail before entry
chart_file: path to generated chart
data_timestamp: when data was observed
```

## Pitfalls

- **Confirmation bias**: Once you identify a pattern, you'll see it everywhere.
  Be rigorous about the criteria. A "sort of looks like a VCP" is not a VCP.
- **Anchoring to price**: Don't think "it used to be at $150 so $100 is cheap."
  Price alone means nothing. Trend structure and pattern quality determine value.
- **Ignoring volume**: Price can lie; volume doesn't. A breakout on low volume
  fails far more often than succeeds. A pullback on high volume is distribution,
  not a buying opportunity.
- **Over-precision**: Levels are zones, not exact prices. An entry "at $52.35"
  when the 21 EMA is at $52.50 is fine. Don't miss a trade over pennies, but
  don't abandon the level concept.
- **Forcing setups**: If the evaluation keeps finding excuses for GO, step back.
  The best setups don't need excuses — they're obviously clean.

## Persistence / Writeback

After producing a GO verdict, create an alert so the user is notified
that a high-quality setup has been identified:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "severity": "INFO",
  "category": "TRADE",
  "title": "Setup GO: SYMBOL (SETUP_TYPE)",
  "message": "SYMBOL scored X/100. Entry zone: $A-$B, stop: $C, target: $D. R:R X:1.",
  "symbol": "TICKER",
  "actionLabel": "View Proposals",
  "actionHref": "/proposals"
}
```

For WAIT verdicts, update the watchlist entry instead:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/watchlist`
```json
{
  "symbol": "TICKER",
  "action": "update",
  "status": "WATCHING",
  "notes": "WAIT — reason. Re-evaluate when condition is met."
}
```

## Verification

- Entry, stop, and target levels are specific prices (not "around $50").
- Stop level corresponds to a structural level (swing low, MA, pattern low).
- R:R calculation is mathematically correct.
- Volume analysis used actual data, not assumptions.
- Weekly and daily timeframes were both evaluated.
- Verdict is one of GO, WAIT, or NO_GO — never ambiguous.
- **GO verdicts were POSTed to `/api/alerts` to notify the user.**
- **WAIT verdicts updated the watchlist via `/api/watchlist`.**
