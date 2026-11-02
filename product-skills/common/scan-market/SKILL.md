---
name: scan-market
description: >
  Scan the US equity universe for actionable swing-trade candidates using
  momentum-mcp screening tools, broker market data, and Finviz screeners.
  Produces a ranked watchlist of 5-15 candidates with evidence. Must run
  assess-market-regime first. Returns NO_TRADE when regime or data quality
  disqualifies new entries.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Screening, Swing-Trading, Stocks, Scanner]
    related_skills: [assess-market-regime, evaluate-setup, analyze-catalysts]
---

# Scan Market

Identify candidate US swing-trade setups from the liquid equity universe.
This skill runs AFTER assess-market-regime has produced a regime score.

## Prerequisites

- Market regime assessment completed for this session.
- If regime is RISK_OFF, return NO_TRADE immediately — do not scan.
- Market must be open or in pre-market; do not scan on weekends/holidays.
  Use broker `get_clock` or momentum-mcp to confirm market calendar.

## Step 1 — Define the Tradeable Universe

Only scan stocks that meet ALL filters defined in `references/CONFIG.md`
under "Universe Filters." Current defaults:

| Filter | Config variable | Default | Why |
|--------|----------------|---------|-----|
| Price | `UNIVERSE_PRICE_MIN` / `MAX` | $5 – $500 | Below min = penny stock. Above max limits sizing flexibility. |
| Avg daily volume (20-day) | `UNIVERSE_AVG_VOLUME_MIN` | 500,000 shares | Below = unreliable fills, wide spreads. |
| Market cap | `UNIVERSE_MARKET_CAP_MIN` | $500M | Below = micro-cap, excess risk. |
| Exchange | `UNIVERSE_EXCHANGES` | NYSE, NASDAQ, AMEX | No OTC, pink sheets, foreign-only. |
| Type | `UNIVERSE_TYPES` | Common stock, ETF | No warrants, rights, units, preferred. |
| Not halted | (always enforced) | Active | Skip halted or pending corporate action. |

**Check CONFIG.md for current values — they may have been adjusted.**

Use `scan_screen` (momentum-mcp SCANLINE) with these filters to get the base universe.
Alternatively, use `run_stock_screen` with appropriate TradingView filter parameters.

## Step 2 — Run Multiple Scan Strategies

Do NOT rely on a single scan. Run several complementary scans and merge results.
Each scan targets a different swing-trade setup type:

### Scan A: Trend Pullback (primary strategy)

Stocks in a daily uptrend pulling back to support. This is the highest-probability
swing setup in a healthy market.

Use `scan_screen` or `scan_run_preset` with filters:
- Price above 200 SMA (long-term uptrend intact)
- Price above 50 SMA (intermediate trend up)
- RSI(14) between 30 and 50 (pulled back, not overbought)
- Price within 3-8% of the 21 EMA (near moving average support)
- Volume on the pullback BELOW average (low-volume pullback = healthy)
- ADX > 20 (trending, not range-bound)

What you're looking for: A stock that has been trending up, pulled back on
declining volume to the 21 EMA or 50 SMA, and is showing signs of stabilization
(small-range candles, decreasing volume, holding above prior swing low).

### Scan B: Volatility Contraction Pattern (VCP)

Use `screen_vcp` (momentum-mcp) which implements Minervini's VCP methodology.
The scan should enforce the full 8-point SEPA Trend Template first:
1. Price above 150-day and 200-day moving averages
2. 150-day MA above 200-day MA, with 200-day rising (1+ months)
3. 50-day MA above both 150 and 200-day MA; price above 50-day
4. Price at least 25-30% above 52-week low, within 25% of 52-week high
5. Relative Strength rating above 70 (ideally 80-90+)

Then look for the VCP signature:
- 2-4 progressive contractions, each ~40-60% shallower than the last
  (e.g., T1: 25% → T2: 12% → T3: 5% → T4: 2%)
- Volume dramatically dried up in the final contraction
- Price near the pivot (high of the final contraction)

VCP is one of the most reliable swing setups. The tightening volatility indicates
supply has been absorbed and a breakout often follows. See evaluate-setup for
the full 8-point criteria and breakout volume requirements.

### Scan C: Breakout from Consolidation

Stocks emerging from a defined range or base on above-average volume
(per Schwab's breakout methodology: enter when price moves past resistance,
set stop at the broken resistance level):
- Price breaking above a resistance level held for 3+ weeks
- Volume on breakout day > 1.5× the 50-day average volume (Minervini
  suggests 100-300% of 50-day average for high-conviction breakouts)
- Relative strength vs SPY positive over prior 1 and 3 months
- No earnings within 5 trading days (avoid earnings trap)

Use `scan_screen` with:
- `close > high[1]` (today above yesterday's high)
- Volume > 1.5× average
- 52-week high proximity (within 15% of high)

### Scan D: Post-Earnings Announcement Drift (PEAD)

Use `screen_pead` (momentum-mcp) to find stocks that gapped up on earnings and
are now pulling back to fill the gap partially — a re-entry opportunity into
confirmed fundamental strength.

Look for:
- Earnings gap-up of 5%+ that occurred 3-15 trading days ago
- Now pulling back on declining volume
- Holding above the pre-earnings close (gap intact)
- EPS and revenue beat expectations

### Scan E: Relative Strength Leaders

Use `scan_relative_strength_leaders` (momentum-mcp) to find stocks that are
outperforming SPY over 1-month, 3-month, and 6-month windows.

Then filter for those that are also pulling back or consolidating (not extended).
RS leaders that are also in a VCP or pullback pattern are the highest-priority candidates.

### Scan F: Momentum / CANSLIM

Use `screen_canslim` (momentum-mcp) for William O'Neil-style growth momentum stocks:
- EPS growth current and prior quarters
- Sales growth
- Relative strength rating high
- Industry group leadership
- Institutional sponsorship increasing

## Step 3 — Merge and Deduplicate

Combine results from all scans. Stocks appearing in multiple scans get a
higher base score (they're being flagged by independent methodologies).

| Appearances | Bonus |
|-------------|-------|
| 1 scan | Base score only |
| 2 scans | +20% to score |
| 3+ scans | +40% to score |

Remove duplicates. Cap the candidate list at 20 for further evaluation.

## Step 4 — Quick Technical Validation

For each candidate, call `analyze_technicals` (momentum-mcp) on the daily
timeframe and `get_tv_analysis` for the TradingView consensus. Eliminate
candidates that fail any of these checks:

### Disqualification criteria (immediate reject)

- **Below 200 SMA**: Not in a long-term uptrend. Exception: recovery play only
  if explicitly noted and regime is RISK_ON.
- **RSI > 80**: Severely overbought, poor risk/reward for new entry.
- **Volume collapse**: Current volume < 30% of 20-day average AND price at
  resistance. Nobody is interested.
- **Extended from 21 EMA by > 15%**: Too far above support. Wait for pullback.
- **Declining 50 SMA slope**: Intermediate trend is down. Don't fight it.
- **Earnings within 3 trading days**: Earnings are a binary event that
  invalidates technical analysis. Skip until after earnings.

### Ranking criteria (score 1-10 for each)

| Factor | Weight | What to evaluate |
|--------|--------|------------------|
| Trend quality | 25% | Clean uptrend with higher highs/lows, ordered EMA stack, slope of 21 EMA |
| Relative strength vs SPY | 20% | Outperforming the index over 1m/3m. Use RS line direction. |
| Volume pattern | 20% | Declining volume on pullback, increasing volume on rallies. Accumulation pattern. |
| Setup tightness | 15% | How well-defined is the entry? Tight VCP > loose pullback. |
| Risk/reward geometry | 10% | Distance from entry to stop vs entry to target. Minimum 2:1 required. |
| Sector strength | 10% | Is the stock's sector/industry currently in leadership? |

## Step 5 — Chart Generation and Visual Verification

For the top 10 candidates, call `generate_chart` (momentum-mcp) to produce
a candlestick chart with EMA overlays. Visually verify:

- The trend structure matches the indicator data
- Support and resistance levels are clear
- The pattern (pullback, VCP, breakout) is visually apparent
- Volume bars confirm the thesis (declining on pullback, expanding on moves up)

Reject any candidate where the chart tells a different story than the indicators.

## Step 6 — Produce Ranked Watchlist

Output the final ranked watchlist with:

```
For each candidate:
  - symbol: ticker
  - setup_type: PULLBACK | VCP | BREAKOUT | PEAD | RS_LEADER | CANSLIM
  - score: 0-100
  - trend_status: description of trend on daily/weekly
  - key_levels:
      entry_zone: approximate area for entry
      stop_area: where the setup invalidates
      target_area: initial upside target
  - volume_assessment: ACCUMULATION | NEUTRAL | DISTRIBUTION
  - relative_strength: vs SPY 1m/3m
  - upcoming_events: earnings date, ex-dividend, etc.
  - scans_matched: which scans flagged this stock
  - risk_note: any concerns or caveats
  - chart_file: path to generated chart image
  - data_timestamp: when the underlying data was observed
```

## NO_TRADE Conditions

Return NO_TRADE with reason codes when:
- Market regime is RISK_OFF
- No candidates pass the disqualification filters
- All candidates have earnings within 3 days
- Market data is stale (quotes older than current session)
- Market is closed (weekend/holiday) and no pre-market data available
- Fewer than 3 candidates score above 60/100 — weak opportunity set

NO_TRADE is a valid and often correct outcome. Do not lower standards to
force a trade. The best traders spend most of their time NOT trading.

## Pitfalls

- **Recency bias**: Do not over-weight stocks you've seen recently or that are
  in the news. The scan should be systematic, not narrative-driven.
- **Sector concentration**: If your top 5 candidates are all in the same sector,
  that's a concentration risk. Flag it and diversify the watchlist.
- **Survivorship bias**: Scans only show current stocks. A stock that was
  delisted last week is missing from the universe. This affects backtests
  more than live scanning, but be aware.
- **Data timing**: Intraday scans during market hours will produce different
  results than end-of-day scans. Prefer end-of-day data for daily swing setups.
  If scanning intraday, note the time and re-validate at close.
- **Over-screening**: Running too many filters produces zero results. Start broad,
  then narrow. Better to manually review 20 charts than to auto-filter to 2
  and miss the best setup.

## Architecture Note — Sequential Orchestration (v2)

As of v2, the web dashboard orchestrates the scan loop:
1. Web pre-fetches the candidate universe from the broker API (market movers, most active).
2. Web calls the Hermes agent ONCE PER STOCK using the `evaluate-candidate` skill.
3. Each stock's result is saved to the DB and pushed to the UI immediately.
4. This avoids depending on bulk MCP tools that may not exist (`scan_screen`,
   `screen_vcp`, etc.) and provides per-stock timeouts + live progress.

The bulk scan strategies (Steps 1-3 above) are the **ideal future state** when
bulk screening MCP tools become available. The `evaluate-candidate` skill
implements the per-stock analysis from Steps 4-6.

This skill is still used by the **pre-market cron** job and **chat interface**
where a single bulk call is appropriate. The web "Run Scan" button uses the
sequential approach for reliability and real-time progress.

## Persistence / Writeback

After producing the scan results, persist them to the web dashboard so they
appear on the Discover page and in the Briefings tab.

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/discover`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "status": "COMPLETED | NO_TRADE",
  "regime": "current regime",
  "noTradeReason": "reason (if NO_TRADE)",
  "triggeredBy": "cron | user",
  "candidates": [
    {
      "symbol": "AAPL",
      "companyName": "Apple Inc.",
      "score": 85,
      "rank": 1,
      "setupType": "VCP",
      "currentPrice": 175.50,
      "entryZone": "$173-$176",
      "stopArea": "$168",
      "targetArea": "$190",
      "rewardToRisk": 2.8,
      "volumeSignal": "ACCUMULATION",
      "relativeStrength": 88,
      "sector": "Technology",
      "earningsDays": 45,
      "scansMatched": ["VCP", "RS_LEADER"],
      "riskNote": "Near all-time high",
      "trendStatus": "Strong uptrend, above all major MAs"
    }
  ]
}
```

Include all candidates ranked by score. Set `status: "NO_TRADE"` with a
`noTradeReason` when regime is RISK_OFF or no valid setups pass filters.

## Verification

- Every candidate has a valid ticker trading on NYSE/NASDAQ/AMEX.
- Price and volume data timestamps are from the current or most recent session.
- No candidate violates the universe filters (price, volume, market cap).
- NO_TRADE was returned when appropriate (RISK_OFF, stale data, no valid setups).
- At least 3 different scan methodologies were used.
- Chart images were generated for top candidates.
- **Scan results were POSTed to `/api/discover` and a 201/200 response received.**
