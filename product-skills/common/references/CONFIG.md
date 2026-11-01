# Altoguarda Trading Configuration

All tunable parameters in one place. Skills reference this file by variable
name instead of hardcoding values. Update this file to change behavior
across all skills simultaneously.

**Owner must review and approve these values before live trading.**

---

## Risk Policy

### Per-trade risk (% of account equity risked if stop is hit)

| Variable | Value | Notes |
|----------|-------|-------|
| `RISK_PCT_RISK_ON` | 0.75% | Experienced, proven strategy. Fidelity/Schwab standard range: 1-2%. |
| `RISK_PCT_RISK_ON_NEW` | 0.50% | New or unproven strategy in RISK_ON regime. |
| `RISK_PCT_RISK_MODERATE` | 0.50% | |
| `RISK_PCT_RISK_CAUTIOUS` | 0.25% | |
| `RISK_PCT_RISK_OFF` | 0.00% | No new entries. |
| `RISK_PCT_MAX` | 1.00% | Hard cap per trade. Never exceed regardless of conviction. |
| `RISK_PCT_REDUCED` | 0.25% | Used for B-grade setups, losing streaks, correlated positions. |

### Position concentration (% of equity in a single position)

| Variable | Value | Notes |
|----------|-------|-------|
| `POSITION_MAX_PCT_CONSERVATIVE` | 10% | Schwab recommends 5-10%. Default for most traders. |
| `POSITION_MAX_PCT_ABSOLUTE` | 20% | Hard cap. Only with high conviction in RISK_ON. |
| `MIN_SHARES` | 10 | Below this, position is too small to manage effectively. |

### Portfolio heat (total planned risk across all open positions)

| Variable | Value | Notes |
|----------|-------|-------|
| `HEAT_MAX_RISK_ON` | 3.0% | Max sum of all position risks if every stop hit simultaneously. |
| `HEAT_MAX_RISK_MODERATE` | 2.0% | |
| `HEAT_MAX_RISK_CAUTIOUS` | 1.0% | |

### Concurrent positions

| Variable | Value | Notes |
|----------|-------|-------|
| `MAX_POSITIONS_RISK_ON` | 5-6 | |
| `MAX_POSITIONS_RISK_MODERATE` | 3-4 | |
| `MAX_POSITIONS_RISK_CAUTIOUS` | 2 | |
| `MAX_POSITIONS_SAME_SECTOR` | 2 | |
| `MAX_POSITIONS_SAME_INDUSTRY` | 1 | |

### Correlation adjustment

| Variable | Value | Notes |
|----------|-------|-------|
| `CORRELATION_REDUCTION_PCT` | 25% | Reduce both positions by this when adding a correlated trade. |

---

## Setup Criteria

### Risk/reward minimums

| Variable | Value | Notes |
|----------|-------|-------|
| `RR_MINIMUM` | 2.0:1 | Below this, skip the trade. |
| `RR_MARGINAL` | 1.5:1 | Acceptable only in RISK_ON with A+ quality. |
| `RR_GOOD` | 2.0-3.0:1 | Standard swing trade range. |
| `RR_EXCELLENT` | >3.0:1 | Prioritize these setups. |

### Maximum stop distance

| Variable | Value | Notes |
|----------|-------|-------|
| `STOP_MAX_PCT` | 8% | If logical stop is wider, reduce size or skip. |

### Earnings blackout

| Variable | Value | Notes |
|----------|-------|-------|
| `EARNINGS_BLACKOUT_DAYS` | 3 | No new entries within this many trading days of earnings. |
| `EARNINGS_CAUTION_DAYS` | 7 | Reduced size / must plan to exit before report. |
| `EARNINGS_CAUTION_SIZE_REDUCTION` | 50% | Position size reduction when in caution zone. |

### Re-entry after stop-out

| Variable | Value | Notes |
|----------|-------|-------|
| `REENTRY_WAIT_DAYS` | 3 | Minimum trading days before re-entering the same stock. |

---

## Universe Filters

| Variable | Value | Notes |
|----------|-------|-------|
| `UNIVERSE_PRICE_MIN` | $5 | Below = penny stock. |
| `UNIVERSE_PRICE_MAX` | $500 | Above limits position sizing flexibility. Adjust if needed. |
| `UNIVERSE_AVG_VOLUME_MIN` | 500,000 shares | 20-day average. Below = unreliable fills, wide spreads. |
| `UNIVERSE_MARKET_CAP_MIN` | $500M | Below = micro-cap, excess idiosyncratic risk. |
| `UNIVERSE_MARKET_CAP_MAX` | None | No upper cap by default. Set if excluding mega-caps. |
| `UNIVERSE_EXCHANGES` | NYSE, NASDAQ, AMEX | No OTC, pink sheets, foreign-only. |
| `UNIVERSE_TYPES` | Common stock, ETF | No warrants, rights, units, preferred. |

---

## Technical Indicator Parameters

These are industry-standard defaults. Change only if you're deliberately
adopting a different methodology.

### Moving averages

| Variable | Value | Used for |
|----------|-------|----------|
| `EMA_FAST` | 8 | Short-term momentum |
| `EMA_SIGNAL` | 21 | Swing-trade trend and pullback reference |
| `EMA_34` | 34 | EMA stack assessment (intermediate) |
| `EMA_55` | 55 | EMA stack assessment (intermediate) |
| `EMA_SLOW` | 89 | EMA stack assessment |
| `SMA_50` | 50 | Intermediate trend |
| `SMA_100` | 100 | Used in some trend templates; compare with SEPA requirements |
| `SMA_150` | 150 | Minervini SEPA trend template |
| `SMA_200` | 200 | Long-term trend |

### Oscillators

| Variable | Value | Notes |
|----------|-------|-------|
| `RSI_PERIOD` | 14 | Standard. Schwab/Fidelity both teach RSI(14). |
| `RSI_OVERSOLD` | 30 | Below = oversold. |
| `RSI_OVERBOUGHT` | 70 | Above = overbought. |
| `RSI_EXTENDED` | 75-80 | Consider tightening stops or partial profits. |
| `RSI_PULLBACK_RANGE` | 35-55 | Healthy pullback zone for trend-following entries. |
| `MACD_FAST` | 12 | Standard MACD fast EMA. |
| `MACD_SLOW` | 26 | Standard MACD slow EMA. |
| `MACD_SIGNAL` | 9 | Standard MACD signal line. |
| `ADX_PERIOD` | 14 | Standard. |
| `ADX_TRENDING` | 25 | Above = trending market. |
| `ADX_RANGE_BOUND` | 20 | Below = no clear trend. |

---

## Market Regime Thresholds

### VIX levels

| Variable | Value | Interpretation |
|----------|-------|----------------|
| `VIX_LOW` | <14 | Low vol, complacent. Good for trend-following. |
| `VIX_NORMAL_HIGH` | 20 | Upper bound of normal. |
| `VIX_ELEVATED` | 20-30 | Reduce positions, wider stops needed. |
| `VIX_HIGH` | 30-40 | Very selective. Consider sitting out. |
| `VIX_PANIC` | >40 | No new swing longs. Protect existing. |

### Breadth thresholds

| Variable | Value | Bullish / Neutral / Bearish |
|----------|-------|-----------------------------|
| `BREADTH_200MA_BULLISH` | >60% | Broad participation in uptrend. |
| `BREADTH_200MA_NEUTRAL` | 40-60% | Mixed. |
| `BREADTH_200MA_BEARISH` | <40% | Narrow or deteriorating market. |
| `BREADTH_50MA_BULLISH` | >65% | |
| `BREADTH_50MA_NEUTRAL` | 40-65% | |
| `BREADTH_50MA_BEARISH` | <40% | |
| `SECTOR_PARTICIPATION_BULLISH` | 7+ of 11 | Most sectors up. |
| `SECTOR_PARTICIPATION_BEARISH` | ≤3 of 11 | Few sectors up. |

---

## VCP / SEPA Methodology Parameters (Minervini)

Source: *Trade Like a Stock Market Wizard* (2013) and published SEPA criteria.

| Variable | Value | Notes |
|----------|-------|-------|
| `SEPA_52WK_LOW_MIN_PCT` | 25-30% | Price must be this far above 52-week low. |
| `SEPA_52WK_HIGH_MAX_PCT` | 25% | Price must be within this of 52-week high. |
| `SEPA_52WK_HIGH_IDEAL_PCT` | 10-15% | Preferred proximity to 52-week high. |
| `SEPA_RS_MIN` | 70 | Relative Strength rating minimum. |
| `SEPA_RS_IDEAL` | 80-90+ | Preferred RS range. |
| `SEPA_200MA_RISING_MIN_MONTHS` | 1 | Minimum months the 200-day MA must be rising. |
| `SEPA_200MA_RISING_IDEAL_MONTHS` | 4-5 | Preferred rising period. |
| `VCP_CONTRACTIONS_MIN` | 2 | Minimum contractions for a valid VCP. |
| `VCP_CONTRACTIONS_MAX` | 4 | Maximum before pattern is considered stale. |
| `VCP_TAPER_RATIO` | 40-60% | Each contraction depth relative to the prior one. |
| `VCP_TYPICAL_PROGRESSION` | 25%→12%→5%→2% | Example contraction depths. |
| `VCP_BREAKOUT_VOLUME_MIN` | 150% of 50-day avg | Minimum volume on breakout candle. |
| `VCP_BREAKOUT_VOLUME_IDEAL` | 200-300% of 50-day avg | Strong institutional demand. |
| `VCP_BASE_DURATION_MIN_WEEKS` | 3 | Too short = not enough consolidation. |
| `VCP_BASE_DURATION_MAX_WEEKS` | 8 | Too long = dead money. |
| `VCP_MAX_BASE_DEPTH` | 35% | First contraction deeper than this = damaged. |

---

## Scan Scoring Weights

| Variable | Value | Notes |
|----------|-------|-------|
| `SCORE_WEIGHT_TREND` | 25% | Trend quality assessment. |
| `SCORE_WEIGHT_RS` | 20% | Relative strength vs SPY. |
| `SCORE_WEIGHT_VOLUME` | 20% | Volume pattern (accumulation vs distribution). |
| `SCORE_WEIGHT_SETUP` | 15% | How well-defined is the entry. |
| `SCORE_WEIGHT_RR` | 10% | Risk/reward geometry. |
| `SCORE_WEIGHT_SECTOR` | 10% | Sector in leadership or lagging. |
| `MULTI_SCAN_BONUS_2` | +20% | Stock appears in 2 different scans. |
| `MULTI_SCAN_BONUS_3` | +40% | Stock appears in 3+ scans. |
| `MIN_SCORE_THRESHOLD` | 60/100 | Below this, not worth pursuing. |

---

## Holding Periods and Time Stops

| Variable | Value | Notes |
|----------|-------|-------|
| `HOLD_PULLBACK_EXPECTED` | 3-10 days | |
| `HOLD_PULLBACK_TIME_STOP` | 10 days | Exit if not profitable after this. |
| `HOLD_VCP_EXPECTED` | 2-8 days | |
| `HOLD_VCP_TIME_STOP` | 5 days | Exit if not moved 1R by then. |
| `HOLD_BREAKOUT_EXPECTED` | 3-12 days | |
| `HOLD_BREAKOUT_FAIL_DAYS` | 3 days | Exit if price falls back below breakout level. |
| `HOLD_PEAD_EXPECTED` | 5-15 days | |
| `HOLD_PEAD_TIME_STOP` | 15 days | Drift effect fades after this. |

---

## Disqualification Thresholds

| Variable | Value | Notes |
|----------|-------|-------|
| `DQ_RSI_OVERBOUGHT` | 80 | Severely overbought, poor R:R for new entry. |
| `DQ_VOLUME_COLLAPSE_PCT` | 30% | Volume below this % of average = no interest. |
| `DQ_EXTENDED_FROM_EMA_PCT` | 15% | Too far above 21 EMA to enter on a pullback. |
| `DQ_ENTRY_DRIFT_MAX_PCT` | 2% | Entry must be within this of most recent quote. |
| `DQ_BREAKOUT_VOLUME_MIN` | 150% of average | Below = no conviction breakout. |

---

## Trailing Stop Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `TRAIL_TRIGGER_MIN_R` | 1.0R | Don't trail until position is profitable by this much. |
| `TRAIL_METHOD_DEFAULT` | swing-low | Default trailing method: swing-low, ma-trail, or breakeven. |
| `TRAIL_ATR_BUFFER` | 1.0-1.5× ATR | Stop should be at least this far below current price. |
| `TRAIL_MA_PERIOD` | 21 EMA | Which moving average to use for MA-trail method. |
| `TRAIL_PARTIAL_PROFIT_AT` | 1.5-2.0R | First partial profit-taking level. |
| `TRAIL_PARTIAL_PCT` | 50% | Sell this portion at first target. |
| `TRAIL_RUNNER_ADDITIONAL_DAYS` | 5-10 | Time stop for the remaining runner. |

---

## Broker-Specific Order Parameters

**These values depend on the selected broker (IBKR or Schwab). The broker
adapter maps these to the correct API format. See ADR-0004 and
broker-adapter.md for broker-specific implementation details.**

### IBKR order parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_IBKR_GTC_DURATION` | Until cancelled | IBKR GTC does not expire after 90 days (unlike Alpaca) |
| `BROKER_IBKR_BRACKET_FORMAT` | `cOID`/`parentId` | Parent + children in single POST |
| `BROKER_IBKR_BRACKET_MAX_LEGS` | 6 | Maximum legs per bracket/complex order |
| `BROKER_IBKR_BRACKET_TIF` | `DAY`, `GTC` | IOC/OPG also available |
| `BROKER_IBKR_EXTENDED_HOURS` | `outsideRTH: true` | Per-order flag |
| `BROKER_IBKR_COID_MAX_LEN` | 64 | Client order ID max length |
| `BROKER_IBKR_COID_UNIQUE_HOURS` | 24 | cOID must be unique within this window |

### Schwab order parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_SCHWAB_GTC_DURATION` | Until cancelled | Schwab GTC persists until filled/cancelled |
| `BROKER_SCHWAB_BRACKET_FORMAT` | `TRIGGER`→`OCO` | Nested order strategy types |
| `BROKER_SCHWAB_BRACKET_TIF` | `DAY`, `GOOD_TILL_CANCEL` | Both legs must match TIF |
| `BROKER_SCHWAB_EXTENDED_HOURS` | `session: SEAMLESS` | Or `NORMAL` for regular hours only |
| `BROKER_SCHWAB_RESPONSE_FORMAT` | `201` + `Location` header | No body on order POST |

---

## Market Calendar and Trading Hours

| Variable | Value | Notes |
|----------|-------|-------|
| `TRADING_HOURS_START` | 9:30 AM ET | Regular session open. |
| `TRADING_HOURS_END` | 4:00 PM ET | Regular session close. |
| `EXTENDED_HOURS_PRE_START` | 4:00 AM ET | IBKR/Schwab pre-market. |
| `EXTENDED_HOURS_POST_END` | 8:00 PM ET | IBKR/Schwab after-hours. |
| `ENTRY_CUTOFF_REGULAR` | 3:45 PM ET | No new bracket entries after this. |
| `ENTRY_CUTOFF_HALF_DAY` | 12:30 PM ET | No new entries after this on half days. |
| `EXTENDED_HOURS_ENTRIES` | Disabled | Agent does not enter in extended hours. |
| `EXTENDED_HOURS_EXITS` | Limit only | Emergency exits only, limit orders only. |
| `FOMC_DAY_ENTRIES` | Disabled | No new entries on FOMC announcement days. |
| `OPEX_WEEK_CAUTION` | true | Extra scrutiny on options expiration week. |

---

## Settlement Rules

| Variable | Value | Notes |
|----------|-------|-------|
| `SETTLEMENT_CYCLE` | T+1 | US equities settle next business day. |
| `SETTLEMENT_CHECK_MORNING` | true | Morning briefing checks buying power impact. |
| `UNSETTLED_CASH_TRADE` | Broker-dependent | IBKR: depends on account type. Schwab: depends on margin agreement. Check account settings. |

---

## Corporate Action Rules

| Variable | Value | Notes |
|----------|-------|-------|
| `CORP_ACTION_CHECK_DAILY` | true | Morning briefing checks for ex-dates, splits. |
| `SPLIT_STOP_RESUBMIT` | true | Auto-resubmit stops after split if cancelled. |
| `EXDIV_STOP_ADJUST` | true | Adjust tight stops on ex-dividend dates. |
| `EXDIV_STOP_THRESHOLD` | 2× dividend | Only adjust if stop is within this of current price. |
| `MERGER_DEFAULT_ACTION` | Exit | Default: exit and redeploy rather than hold through merger. |
| `DELISTING_WARNING_ACTION` | Immediate exit | Exit as soon as delisting risk is confirmed. |

---

## Watchlist Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `MAX_WATCHLIST_SIZE` | 30 | Maximum concurrent watchlist entries. |
| `WATCHLIST_EXPIRY_DEFAULT_DAYS` | 30 | Auto-remove after this if not triggered. |
| `ALERT_COOLDOWN_MINUTES` | 60 | Minimum time between repeat alerts per symbol. |
| `ALERT_MAX_PER_SYMBOL_PER_DAY` | 10 | Prevent alert fatigue from choppy action. |
| `ENTRY_ZONE_WIDTH_PCT` | 3% | Buy zone = buy_point to buy_point + this %. |
| `APPROACH_ALERT_PCT` | 2% | Alert when price is within this of buy point. |

---

## Review Schedule Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `EOD_REVIEW_TIME` | 4:15 PM ET | End-of-day review trigger (Hermes blueprint). |
| `MORNING_BRIEFING_TIME` | 8:30 AM ET | Morning briefing trigger. |
| `WEEKLY_REVIEW_DAY` | Saturday | Weekly review day. |
| `MONTHLY_REVIEW_DAY` | 1st Saturday | Monthly review trigger. |
| `QUARTERLY_REVIEW_MONTHS` | Jan, Apr, Jul, Oct | Quarterly review months. |
| `IMPROVEMENT_FOCUS_COUNT` | 1 | Exactly ONE improvement per week. |
| `PARAMETER_CHANGES_PER_QUARTER` | 1 | Maximum config changes per quarter. |
| `MIN_TRADES_FOR_PARAMETER_EVAL` | 20 | Minimum trades before evaluating a change. |

---

## Emergency and Escalation Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `UNPROTECTED_POSITION_TIMEOUT_SEC` | 60 | Alert if stops not confirmed in this time. |
| `BROKER_DISCONNECT_RETRY_SEC` | 30 | Retry interval during API outage. |
| `BROKER_DISCONNECT_ESCALATE_MIN` | 5 | Escalate to human after this many minutes. |
| `MAX_RECOVERY_ATTEMPTS` | 2 | Escalate after this many failed recoveries. |
| `ERROR_BLOCK_NEW_ENTRIES` | true | Block new entries during error recovery. |

---

## Tax Tracking Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `WASH_SALE_WINDOW_DAYS` | 30 | Calendar days before AND after a loss sale. |
| `COST_BASIS_METHOD` | FIFO | Default: First In, First Out. |
| `TAX_HARVEST_SEASON` | Q4 | Primary tax-loss harvesting consideration period. |
| `TAX_HARVEST_WAIT_DAYS` | 31 | Days to wait before repurchasing after harvest. |
| `MAX_ORDINARY_INCOME_OFFSET` | $3,000 | IRS max loss deduction against ordinary income. |

---

## Approval Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `APPROVAL_EXPIRY_MARKET_HOURS` | 30 minutes | Approval valid for this long during market hours. |
| `APPROVAL_EXPIRY_OUTSIDE_HOURS` | Until next open + 15 min | Pre-market approvals last until session starts. |
| `APPROVAL_MAX_ABSOLUTE` | 4 hours | Hard cap regardless of session. |
| `APPROVAL_HASH_ALGORITHM` | SHA-256 | Payload hash for integrity binding. |
| `APPROVAL_LIVE_REQUIRES_AUTH` | true | LIVE mode requires authenticated identity, not chat text. |
| `APPROVAL_PAPER_CHAT_OK` | true | PAPER mode allows chat-based approval for convenience. |

---

## Data Quality Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `DATA_QUOTE_MAX_AGE_SEC` | 60 | Quote freshness during market hours. |
| `DATA_ORDER_STATUS_MAX_AGE_SEC` | 30 | Order status freshness. |
| `DATA_ACCOUNT_MAX_AGE_SEC` | 120 | Account balance freshness. |
| `DATA_CLOCK_MAX_AGE_SEC` | 300 | Market clock freshness. |
| `DATA_BARS_MAX_AGE_MIN` | 15 | Daily bar freshness during market hours. |
| `DATA_TECHNICALS_MAX_AGE_MIN` | 30 | Technical indicator freshness. |
| `DATA_BREADTH_MAX_AGE_MIN` | 60 | Market breadth freshness. |
| `DATA_EARNINGS_MAX_AGE_HOURS` | 24 | Earnings calendar freshness. |
| `DATA_FILINGS_MAX_AGE_HOURS` | 24 | SEC filing freshness. |
| `DATA_NEWS_MAX_AGE_HOURS` | 4 | News freshness. |
| `DATA_FUNDAMENTALS_MAX_AGE_HOURS` | 24 | Fundamentals freshness. |
| `DATA_CROSS_SOURCE_MAX_DIVERGENCE_PCT` | 1% | Max acceptable quote divergence between sources. |
| `DATA_MCP_HEALTH_TIMEOUT_SEC` | 15 | MCP server health check timeout. |

---

## Portfolio Circuit Breaker Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `DAILY_LOSS_LIMIT_PCT` | 2.0% | Block new entries if daily P&L drops below this. |
| `DAILY_LOSS_WARNING_PCT` | 1.5% | Warn (REQUIRES_REVIEW) at this level. |
| `MAX_DRAWDOWN_PAUSE_PCT` | 10% | Pause all new entries if drawdown exceeds this. |
| `MAX_DRAWDOWN_WARNING_PCT` | 7% | Warn at this level. |
| `DRAWDOWN_RESUME_PCT` | 5% | Resume trading when drawdown recovers to within this of HWM. |

---

## Scaling In (Pyramiding) Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `SCALE_IN_MAX_ADDS` | 2 | Maximum additional entries to an existing position. |
| `SCALE_IN_MIN_PROFIT_R` | 1.0R | Position must be profitable by at least this before adding. |
| `SCALE_IN_REGIME_REQUIRED` | RISK_ON, MODERATE | Only add in these regimes. |
| `SCALE_IN_RSI_MAX` | 70 | Don't add if RSI is above this (extended). |
| `SCALE_IN_EXTENDED_FROM_EMA_MAX` | 8% | Don't add if price is this far above 21 EMA. |

---

## Promotion (Paper to Live) Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `PROMOTE_MIN_PAPER_DAYS` | 60 | Minimum paper trading days before live consideration. |
| `PROMOTE_MIN_PAPER_TRADES` | 30 | Minimum paper trades to evaluate. |
| `PROMOTE_MAX_PAPER_DRAWDOWN_PCT` | 15% | Paper max drawdown must be below this. |
| `PROMOTE_LIVE_DAILY_LOSS_ROLLBACK_PCT` | 3% | Auto-rollback to paper if live daily loss exceeds. |
| `PROMOTE_LIVE_MAX_DRAWDOWN_PCT` | 10% | Auto-rollback if live drawdown exceeds. |

---

## Backtest Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `BACKTEST_ENTRY_SLIPPAGE_PCT` | 0.1% | Assumed slippage on entry fills. |
| `BACKTEST_STOP_SLIPPAGE_PCT` | 0.2% | Assumed slippage on stop fills (wider due to urgency). |
| `BACKTEST_IN_SAMPLE_PCT` | 65% | Portion of data for training/tuning. |
| `BACKTEST_OUT_OF_SAMPLE_PCT` | 35% | Portion of data for validation. |
| `BACKTEST_MIN_SAMPLE_TRADES` | 30 | Minimum trades for statistical significance. |

---

## Audit Trail Parameters

| Variable | Value | Notes |
|----------|-------|-------|
| `AUDIT_RETENTION_ORDERS` | 7 years | Tax compliance requirement. |
| `AUDIT_RETENTION_APPROVALS` | 7 years | Tax and compliance. |
| `AUDIT_RETENTION_POSITIONS` | 7 years | Tax and compliance. |
| `AUDIT_RETENTION_RISK` | 3 years | Operational analysis. |
| `AUDIT_RETENTION_DATA` | 1 year | Debugging. |
| `AUDIT_RETENTION_RECON` | 3 years | Operational analysis. |
| `AUDIT_RETENTION_CONFIG` | Permanent | Always know historical settings. |
| `AUDIT_RETENTION_ERRORS` | 3 years | Incident analysis. |
| `AUDIT_RETENTION_NOTIFICATIONS` | 1 year | Delivery verification. |
| `AUDIT_RETENTION_SESSIONS` | 1 year | Operational health. |

---

## MCP Tool Names

**These are the tool names as of October 2026. They may change with MCP
server updates. If a tool call fails, check the server's current tool list.**

### Broker MCP (IBKR or Schwab — via broker adapter interface)

The broker adapter wraps the selected broker's API and exposes a
uniform interface. The adapter maps these to broker-native API calls.

| Function | Adapter method | Alpaca API | IBKR API | Schwab API |
|----------|---------------|------------|----------|------------|
| Account info | `getAccount()` | `GET /v2/account` | `GET /portfolio/accounts` | `GET /trader/v1/accounts/{hash}` |
| Positions | `getPositions()` | `GET /v2/positions` | `GET /portfolio/{id}/positions` | `GET /trader/v1/accounts/{hash}` |
| Orders | `getOpenOrders()` | `GET /v2/orders?status=open` | `GET /iserver/account/orders` | `GET /trader/v1/accounts/{hash}/orders` |
| Place order | `submitOrder()` | `POST /v2/orders` | `POST /iserver/account/{id}/orders` | `POST /trader/v1/accounts/{hash}/orders` |
| Bracket | `submitBracket()` | `POST /v2/orders` (order_class=bracket) | `POST /iserver/account/{id}/orders` (cOID) | `POST /trader/v1/accounts/{hash}/orders` (TRIGGER→OCO) |
| Cancel order | `cancelOrder()` | `DELETE /v2/orders/{id}` | `DELETE /iserver/account/{id}/order/{oid}` | `DELETE /trader/v1/accounts/{hash}/orders/{oid}` |
| Latest quote | `get_quote` | `GET /iserver/marketdata/snapshot` | `GET /marketdata/v1/quotes` |
| Historical bars | `get_bars` | `GET /iserver/marketdata/history` | `GET /marketdata/v1/pricehistory` |
| Portfolio history | `get_portfolio_history` | `GET /pa/performance` | `GET /trader/v1/accounts/{hash}/transactions` |
| Market clock | `get_clock` | (derive from calendar) | (derive from calendar) |
| Market calendar | `get_calendar` | `GET /trsrv/calendar` | (use `market-calendar` skill) |

### momentum-mcp

| Function | Tool name |
|----------|-----------|
| Technical indicators | `analyze_technicals` |
| TradingView consensus | `get_tv_analysis` |
| Historical data | `get_historical_data` |
| Chart generation | `generate_chart` |
| Stock screen | `run_stock_screen`, `scan_screen` |
| Preset scan | `scan_run_preset` |
| VCP screen | `screen_vcp` |
| PEAD screen | `screen_pead` |
| CANSLIM screen | `screen_canslim` |
| Market breadth | `scan_market_breadth`, `analyze_breadth` |
| Sector rotation | `scan_sector_rotation` |
| Sector breakdown | `scan_sector_breakdown` |
| Volume leaders | `scan_volume_leaders` |
| New highs/lows | `scan_new_highs_lows` |
| RS leaders | `scan_relative_strength_leaders` |
| Top movers | `scan_top_movers` |
| EMA stack scan | `scan_ema_stack_scan` |
| Uptrend participation | `analyze_uptrend_participation` |
| Market regime | `get_market_environment`, `detect_macro_regime` |
| Momentum pulse | `get_momentum_pulse` |
| Ticker news | `fetch_ticker_news` |
| Article text | `extract_article_text` |
| Earnings calendar | `get_earnings_calendar`, `scan_earnings_radar` |
| SEC filings | `get_sec_filings` |
| Fundamentals | `get_fundamentals` |
| Symbol compare | `scan_compare` |
| Symbol lookup | `scan_lookup_symbol` |
| ETF flow | `etf_institutional_flow`, `etf_institutional_trend` |
| Institutional stakes | `get_stakes_held` |
| Backtest | `backtest_strategy` |

### Equibles MCP

| Function | Tool name |
|----------|-----------|
| SEC filings | (check server tool list) |
| 13F holdings | (check server tool list) |
| Fundamentals | (check server tool list) |

### Finviz MCP

| Function | Tool name |
|----------|-----------|
| Stock screener | (check server tool list) |
| Fundamentals | (check server tool list) |
| Market calendar | `get_market_calendar` |

---

## Broker Configuration

### Broker selection

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_PRIMARY` | `ibkr` | Primary broker. Options: `ibkr`, `schwab` |
| `BROKER_PAPER_PROVIDER` | `ibkr` | Paper trading always via IBKR (Schwab has no API paper) |

### IBKR configuration

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_IBKR_GATEWAY_HOST` | `127.0.0.1` | IB Gateway / TWS host |
| `BROKER_IBKR_GATEWAY_PORT_LIVE` | `4001` | IB Gateway live port (TWS: 7496) |
| `BROKER_IBKR_GATEWAY_PORT_PAPER` | `4002` | IB Gateway paper port (TWS: 7497) |
| `BROKER_IBKR_ACCOUNT_ID` | *(set per environment)* | IBKR account ID |
| `BROKER_IBKR_CLIENT_ID` | `0` | API client ID (0 for primary, TWS supports up to 32) |
| `BROKER_IBKR_COID_PREFIX` | `ar-` | Prefix for client order IDs (max 64 chars total) |
| `BROKER_IBKR_MAX_BRACKET_LEGS` | `6` | IBKR limit: 6 legs per bracket/complex order |
| `BROKER_IBKR_RESTART_QUIET_MIN` | `15` | Minutes to pause trading around daily gateway restart |

### Schwab configuration

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_SCHWAB_APP_KEY` | *(set per environment)* | Schwab developer app key |
| `BROKER_SCHWAB_APP_SECRET` | *(set per environment)* | Schwab developer app secret |
| `BROKER_SCHWAB_CALLBACK_URL` | `https://127.0.0.1` | OAuth callback URL |
| `BROKER_SCHWAB_ACCOUNT_HASH` | *(set per environment)* | Hashed account ID from `/accountNumbers` |
| `BROKER_SCHWAB_SESSION` | `NORMAL` | Trading session. Only NORMAL is characterized. |

### Session and token health

| Variable | Value | Notes |
|----------|-------|-------|
| `BROKER_TOKEN_WARNING_HOURS` | `24` | Hours before token expiry to alert owner |
| `BROKER_TOKEN_CRITICAL_HOURS` | `4` | Hours before expiry — critical alert |
| `BROKER_SESSION_CHECK_INTERVAL_SEC` | `60` | Health check frequency (seconds) |
| `BROKER_IBKR_2FA_ALERT_DAY` | `Saturday` | Day to remind owner about weekly 2FA |
| `BROKER_SCHWAB_REFRESH_DAY` | `Friday` | Day to remind owner to refresh 7-day token |

---

## VCP Detection Algorithm

| Variable | Value | Notes |
|----------|-------|-------|
| `VCP_BASE_MIN_DEPTH_PCT` | 8% | Minimum base depth to qualify |
| `VCP_BASE_MAX_DEPTH_PCT` | 35% | Maximum base depth (too deep = damaged stock) |
| `VCP_BASE_MIN_LENGTH_DAYS` | 15 | ~3 weeks minimum consolidation |
| `VCP_BASE_MAX_LENGTH_DAYS` | 130 | ~6 months maximum |
| `VCP_PIVOT_WINDOW` | 5 | Bars each side for swing high/low detection |
| `VCP_CONTRACTION_MIN_DEPTH_PCT` | 2.0% | Below this is noise, not a contraction |
| `VCP_CONTRACTION_MIN_BARS` | 3 | Minimum bars per contraction |
| `VCP_TAPER_MAX_RATIO` | 0.85 | Max ratio of current/previous contraction depth |
| `VCP_VOL_DRYUP_MAX_RATIO` | 0.70 | Volume in final contraction must be < 70% of 50d avg |
| `VCP_PIVOT_PROXIMITY_PCT` | 5.0% | Must be within 5% of pivot to be actionable |
| `VCP_PRIOR_UPTREND_MIN_PCT` | 20% | Min gain in 8 weeks before base |
| `VCP_MIN_CONTRACTIONS` | 2 | Minimum contractions for valid VCP |
| `VCP_MAX_CONTRACTIONS` | 4 | More than this = stale pattern |

---

## Gap-Risk Sizing

| Variable | Value | Notes |
|----------|-------|-------|
| `GAP_RISK_MAX_PCT` | 2.0% | Max loss per position if worst historical gap repeats |
| `GAP_RISK_EARNINGS_MULT` | 2.0 | Multiply gap estimate if earnings within 15 days |
| `STRESS_MAX_PCT` | 8.0% | Max total portfolio loss in simultaneous gap scenario |

---

## Data Freshness and Silent Death Detection

| Variable | Value | Notes |
|----------|-------|-------|
| `QUOTE_MAX_AGE_SECONDS` | 60 | Individual quote staleness during market hours |
| `SPY_HEARTBEAT_INTERVAL_SEC` | 30 | SPY canary check frequency |
| `DATA_RECONNECT_AFTER_SEC` | 120 | Attempt reconnect after this many seconds |
| `DATA_MAX_RECONNECT_ATTEMPTS` | 3 | Then alert human |
| `DATA_FEED_DEAD_THRESHOLD_SEC` | 120 | SPY quote older than this = feed is dead |
| `QUOTE_SANITY_MAX_MOVE_PCT` | 10 | Reject quote if > 10% move from last known |

---

## Watchdog Configuration

| Variable | Value | Notes |
|----------|-------|-------|
| `WATCHDOG_HEARTBEAT_INTERVAL_SEC` | 30 | Altoguarda → watchdog heartbeat |
| `WATCHDOG_MISSED_BEATS_ALERT` | 3 | Alert after N missed heartbeats (90s) |
| `WATCHDOG_STOP_CHECK_INTERVAL_SEC` | 300 | Verify all positions have stops (5 min) |
| `WATCHDOG_DRAWDOWN_CHECK_INTERVAL_SEC` | 60 | Check portfolio drawdown |
| `WATCHDOG_DATA_CHECK_INTERVAL_SEC` | 60 | Check quote freshness |
| `WATCHDOG_GATEWAY_CHECK_INTERVAL_SEC` | 30 | Check IB Gateway process alive |

---

## IB Gateway Management

| Variable | Value | Notes |
|----------|-------|-------|
| `IBKR_RESTART_HOUR_UTC` | 7 | 2 AM ET (Gateway daily restart window) |
| `IBKR_RESTART_MAX_ATTEMPTS` | 3 | Max restart retries |
| `IBKR_RESTART_COOLDOWN_SEC` | 300 | 5 min between retry attempts |
| `IBKR_API_READY_TIMEOUT_SEC` | 60 | Max wait for API ready after restart |
| `IBKR_NO_RESTART_WINDOW_START` | `09:30` | ET — never restart during market |
| `IBKR_NO_RESTART_WINDOW_END` | `16:00` | ET — never restart during market |

---

## Write-Ahead Log (WAL)

| Variable | Value | Notes |
|----------|-------|-------|
| `WAL_ENABLED` | true | Must be true for production safety |
| `WAL_MAX_UNRECONCILED` | 0 | Trading blocked if any WAL entries unreconciled |
| `WAL_WRITE_TIMEOUT_MS` | 50 | Max acceptable WAL write latency |

---

## Order State Machine

| Variable | Value | Notes |
|----------|-------|-------|
| `ORDER_ACK_TIMEOUT_SEC` | 30 | Mark UNKNOWN if no broker response in 30s |
| `ORDER_FILL_VERIFY_DELAY_SEC` | 5 | Wait before verifying fill with broker |
| `ORDER_CANCEL_VERIFY_DELAY_SEC` | 3 | Wait before checking cancellation |
| `STOP_VERIFY_CRON_SEC` | 60 | Check all positions have stops every 60s |

---

## How Skills Should Reference This File

Instead of writing `RSI(14) between 30 and 50`, skills should write:

> RSI(`RSI_PERIOD`) between `RSI_OVERSOLD` and `RSI_PULLBACK_RANGE` upper bound
> (see CONFIG.md for current values)

This way, changing a value in CONFIG.md changes the behavior across all skills
without editing each one individually.

For values that are structural to a methodology (like the 8-point SEPA template),
keep the explanation in the skill but reference the CONFIG.md variable for
the specific thresholds.
