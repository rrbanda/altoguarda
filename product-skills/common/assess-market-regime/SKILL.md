---
name: assess-market-regime
description: >
  Determine current market regime (bull, bear, choppy/range-bound) and set
  exposure guidance before scanning for trades. Use at the start of every
  trading session, before scan-market. Drives position count, size, and
  aggressiveness. Calls momentum-mcp breadth/regime tools and broker
  market-data tools.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Market-Regime, Breadth, Risk, Swing-Trading]
    related_skills: [scan-market, risk-sizing, morning-briefing]
---

# Assess Market Regime

**All thresholds (VIX levels, breadth percentages, exposure limits) are in
`references/CONFIG.md`. Read that file for current values. Numbers in this
skill are defaults that may have been adjusted.**

Run this skill **first** each session, before scanning or proposing trades.
The market regime determines how aggressively you deploy capital.

## Why This Matters

Most swing-trade losses come from fighting the market environment. A great
setup in a deteriorating broad market has far worse odds than a mediocre
setup in a healthy uptrend. Position count and size must flex with regime.

## Step 1 — Check the Major Indices

Evaluate the daily and weekly charts of SPY, QQQ, and IWM. For each:

1. Call `analyze_technicals` (momentum-mcp) for each symbol on the daily timeframe.
2. Call `get_historical_data` (momentum-mcp) for 60 daily bars to see trend context.
3. Check `get_tv_analysis` (momentum-mcp) for the 26-indicator consensus.

### What to evaluate

- **Trend direction**: Is price above or below the 50-day and 200-day SMA?
  Above both = uptrend. Below 50 but above 200 = weakening. Below both = downtrend.
- **EMA stack order**: Healthy uptrend has EMA 8 > 21 > 34 > 55 > 89.
  Inverted stack = confirmed downtrend. Mixed = choppy/transitional.
- **Slope of the 21 EMA**: Rising = momentum favoring bulls. Flat = range. Falling = bearish.
- **RSI(14)**: Between 45-70 in uptrend is healthy. Below 40 = weakening momentum.
  Persistent >70 can mean late-stage or blow-off. Below 30 = oversold but not safe to buy in downtrend.
- **MACD**: Above zero line with positive histogram = bullish momentum.
  Below zero = bearish pressure. Histogram shrinking = momentum fading.
- **ADX(14)**: Above 25 = trending (direction determined by DI+/DI-).
  Below 20 = range-bound, low-conviction environment.

### Index-level verdict

Score each index as one of:
- **STRONG_UPTREND**: Price above rising 21/50 EMA, EMA stack ordered, ADX > 25 with DI+ leading.
- **UPTREND**: Price above 50 SMA, generally rising, minor pullbacks contained above 21 EMA.
- **NEUTRAL**: Price oscillating around flat 50 SMA, no clear direction, ADX < 20.
- **DOWNTREND**: Price below declining 50 SMA, lower highs and lower lows forming.
- **STRONG_DOWNTREND**: Price below declining 50 and 200 SMA, EMA stack inverted, high-volume selling.

## Step 2 — Market Breadth Analysis

Breadth reveals whether the index is being carried by a few mega-caps or
supported broadly. Use momentum-mcp tools:

1. Call `scan_market_breadth` or `analyze_breadth` for the US stock market.
2. Call `scan_new_highs_lows` to see the new-high vs. new-low ratio.
3. Call `analyze_uptrend_participation` for percentage of stocks participating.

### Key breadth metrics

| Metric | Bullish | Neutral | Bearish |
|--------|---------|---------|---------|
| % stocks above 200-day MA | > 60% | 40-60% | < 40% |
| % stocks above 50-day MA | > 65% | 40-65% | < 40% |
| New 52-week highs vs lows | Highs > 3× lows | Roughly even | Lows > highs |
| Advance/decline line | Rising, confirming index | Flat | Diverging from index (bearish) |
| Sector participation | 7+ of 11 sectors up | 4-6 sectors | 3 or fewer sectors up |

### Breadth divergence warning

If SPY is making new highs but breadth is narrowing (fewer stocks above 50-day
MA, A/D line diverging, new highs shrinking), this is a **late-stage** signal.
Reduce new exposure, tighten stops on existing positions, avoid chasing extended
names.

## Step 3 — Sector Rotation and Leadership

1. Call `scan_sector_rotation` (momentum-mcp) to see which sectors are leading/lagging.
2. Call `scan_sector_breakdown` for sector-level detail.

### Interpretation

- **Early bull**: Financials, consumer discretionary, small-caps leading.
- **Mid bull**: Technology, industrials, materials leading. Broad participation.
- **Late bull**: Utilities, staples, healthcare outperforming. Defensive rotation = caution.
- **Bear**: Energy outperformance alone is not bullish. Cash, short-duration, defensive leadership.

Focus scans on leading sectors. Avoid lagging sectors even if individual charts look decent.

## Step 4 — Volatility and Risk Environment

1. Get VIX level from `get_stock_latest_quote` (broker adapter) or `scan_lookup_symbol` for VIX.
2. Call `get_historical_data` for VIX to see its trend.

### VIX interpretation for swing trading

| VIX Level | Environment | Implication |
|-----------|-------------|-------------|
| < 14 | Low volatility, complacent | Good for trend-following; stops can be tighter. Risk of sharp reversal if VIX spikes. |
| 14-20 | Normal | Standard position sizing and stop widths. |
| 20-30 | Elevated fear | Reduce position count. Wider stops needed (ATR expands). Only highest-conviction setups. |
| 30-40 | High fear | Very selective. Consider sitting out or trading only the strongest names. Gap risk is extreme. |
| > 40 | Panic/crisis | Do NOT initiate new swing longs. Protect existing positions. Wait for stabilization. |

**VIX trend matters more than level.** VIX rising from 14 to 22 is worse than VIX
falling from 28 to 22. Rising VIX = expanding risk, falling VIX = calming conditions.

## Step 5 — Composite Regime Score and Exposure Guidance

Combine the inputs into a regime classification:

### REGIME: RISK-ON (strong/confirmed uptrend)
- Indices: at least 2 of 3 in UPTREND or better
- Breadth: >60% above 200 MA, new highs expanding
- VIX: below 20 and stable or falling
- **Exposure guidance**: Full position count (up to 5-6 concurrent positions).
  Standard position sizing per risk-sizing skill. Be aggressive on A+ setups.

### REGIME: RISK-MODERATE (uptrend with caveats)
- Indices: mixed, at least 1 in uptrend but breadth narrowing or VIX rising
- Breadth: 40-60% participation, A/D line flattening
- VIX: 18-25 range
- **Exposure guidance**: Reduce to 3-4 concurrent positions. Require higher
  setup quality (skip B-grade setups). Consider smaller position sizes.

### REGIME: RISK-CAUTIOUS (neutral/choppy)
- Indices: sideways, no clear trend, ADX < 20 across indices
- Breadth: mixed, no leadership
- VIX: 20-30 or rising
- **Exposure guidance**: Maximum 2 positions. Only pristine setups with tight
  risk. Consider reducing standard position size by 50%. Many sessions will
  correctly produce NO_TRADE.

### REGIME: RISK-OFF (downtrend/bear)
- Indices: below declining 50 SMA, lower lows
- Breadth: < 40% above 200 MA, new lows expanding
- VIX: above 25 and rising
- **Exposure guidance**: NO new long swing entries. Focus on protecting existing
  positions. Cash is a position. Wait for regime change (price reclaiming
  50 SMA + breadth stabilizing + VIX turning down).

## Output Format

Return a structured assessment:
- `regime`: RISK_ON | RISK_MODERATE | RISK_CAUTIOUS | RISK_OFF
- `max_new_positions`: integer (0 in RISK_OFF)
- `position_size_modifier`: 1.0 | 0.75 | 0.50 | 0.0
- `index_scores`: {SPY: verdict, QQQ: verdict, IWM: verdict}
- `breadth_summary`: one-line breadth health
- `vix_level`: number
- `vix_trend`: RISING | STABLE | FALLING
- `leading_sectors`: list
- `lagging_sectors`: list
- `warnings`: list of specific concerns (divergences, late-stage signals, event risks)
- `observation_time`: timestamp of the data used

## Pitfalls

- Do NOT override the regime with individual stock enthusiasm. A great chart in
  a RISK_OFF market is a trap more often than not.
- Do NOT treat a single green day as a regime change. Require 3+ days of
  improving breadth and index behavior to upgrade from RISK_OFF.
- Do NOT rely solely on SPY. IWM (small caps) often leads regime changes in both
  directions. QQQ can mask breadth problems when mega-cap tech is strong.
- VIX mean-reverts, but "cheap VIX" does not mean the market cannot fall.
- Weekend/holiday gaps can invalidate a regime read. Re-assess on the first
  session after any extended closure.

## Verification

- The regime assessment is consistent with what a visual inspection of daily
  SPY/QQQ/IWM charts would show.
- The exposure guidance is conservative (erring on less exposure when uncertain).
- No new long positions are recommended in a RISK_OFF regime.
- Breadth data timestamps are from the current or most recent completed session.
