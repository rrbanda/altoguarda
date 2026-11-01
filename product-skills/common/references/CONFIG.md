# Altoguarda Trading Configuration

Strategy parameters for agent decision-making. Infrastructure parameters
(timeouts, retention, WAL, broker config) are in `.env` and code — not here.

**Values below can be overridden via environment variables (RISK_*) or the
config_snapshots DB table. See .env.example for the full list.**

---

## Risk Policy

### Per-trade risk (% of equity risked if stop hit)

| Variable | Value | Notes |
|----------|-------|-------|
| `RISK_PCT_RISK_ON` | 0.75% | Standard per-trade risk in bullish regime |
| `RISK_PCT_RISK_ON_NEW` | 0.50% | New or unproven strategy |
| `RISK_PCT_RISK_MODERATE` | 0.50% | |
| `RISK_PCT_RISK_CAUTIOUS` | 0.25% | |
| `RISK_PCT_RISK_OFF` | 0.00% | No new entries |
| `RISK_PCT_MAX` | 1.00% | Hard cap per trade — never exceed |
| `RISK_PCT_REDUCED` | 0.25% | B-grade setups, losing streaks, correlated positions |

### Position concentration

| Variable | Value |
|----------|-------|
| `POSITION_MAX_PCT` | 10-20% | Max equity in a single position |
| `MIN_SHARES` | 10 | Below this, position too small to manage |

### Portfolio heat (sum of all position risks)

| Variable | Value |
|----------|-------|
| `HEAT_MAX_RISK_ON` | 3.0% |
| `HEAT_MAX_RISK_MODERATE` | 2.0% |
| `HEAT_MAX_RISK_CAUTIOUS` | 1.0% |

### Concurrent positions

| Variable | Value |
|----------|-------|
| `MAX_POSITIONS_RISK_ON` | 5-6 |
| `MAX_POSITIONS_RISK_MODERATE` | 3-4 |
| `MAX_POSITIONS_RISK_CAUTIOUS` | 2 |
| `MAX_POSITIONS_SAME_SECTOR` | 2 |

### Circuit breakers

| Variable | Value |
|----------|-------|
| `DAILY_LOSS_LIMIT_PCT` | 2.0% | Block new entries |
| `MAX_DRAWDOWN_PAUSE_PCT` | 10% | Managed closure |

---

## Setup Criteria

### Risk/reward minimums

| Variable | Value |
|----------|-------|
| `RR_MINIMUM` | 2.0:1 |
| `RR_MARGINAL` | 1.5:1 | Only in RISK_ON with A+ quality |
| `RR_GOOD` | 2.0-3.0:1 |
| `RR_EXCELLENT` | >3.0:1 |

### Stop and entry rules

| Variable | Value |
|----------|-------|
| `STOP_MAX_PCT` | 8% | Wider → reduce size or skip |
| `EARNINGS_BLACKOUT_DAYS` | 3 | No entries within 3 days of earnings |
| `EARNINGS_CAUTION_DAYS` | 7 | Reduced size if within 7 days |
| `REENTRY_WAIT_DAYS` | 3 | After stop-out on same stock |

---

## Universe Filters

| Variable | Value |
|----------|-------|
| `PRICE_MIN` | $5 |
| `PRICE_MAX` | $500 |
| `AVG_VOLUME_MIN` | 500,000 shares (20-day) |
| `MARKET_CAP_MIN` | $500M |
| `EXCHANGES` | NYSE, NASDAQ, AMEX |

---

## Market Regime Thresholds

### VIX levels

| VIX | Interpretation |
|-----|----------------|
| <14 | Low vol — good for trend-following |
| 14-20 | Normal |
| 20-30 | Elevated — reduce positions |
| 30-40 | High — very selective |
| >40 | Panic — no new swing longs |

### Breadth

| Metric | Bullish | Neutral | Bearish |
|--------|---------|---------|---------|
| % above 200MA | >60% | 40-60% | <40% |
| % above 50MA | >65% | 40-65% | <40% |
| Sectors up | 7+ of 11 | 4-6 | ≤3 |

---

## VCP / SEPA Parameters

| Variable | Value |
|----------|-------|
| `SEPA_RS_MIN` | 70 |
| `SEPA_RS_IDEAL` | 80-90+ |
| `VCP_CONTRACTIONS_MIN` | 2 |
| `VCP_CONTRACTIONS_MAX` | 4 |
| `VCP_TAPER_RATIO` | 40-60% |
| `VCP_BREAKOUT_VOLUME_MIN` | 150% of 50-day avg |
| `VCP_MAX_BASE_DEPTH` | 35% |

---

## Trailing Stops

| Variable | Value |
|----------|-------|
| `TRAIL_TRIGGER_MIN_R` | 1.0R |
| `TRAIL_METHOD_DEFAULT` | swing-low |
| `TRAIL_PARTIAL_PROFIT_AT` | 1.5-2.0R |
| `TRAIL_PARTIAL_PCT` | 50% |

---

## Holding Periods

| Setup | Expected | Time stop |
|-------|----------|-----------|
| PULLBACK | 3-10 days | 10 days |
| VCP | 2-8 days | 5 days |
| BREAKOUT | 3-12 days | 3 days (if below breakout) |
| PEAD | 5-15 days | 15 days |

---

## Disqualification

| Condition | Threshold |
|-----------|-----------|
| RSI overbought | >80 |
| Volume collapse | <30% of avg |
| Extended from 21 EMA | >15% |
| Entry drift from quote | >2% |

---

## Watchlist

| Variable | Value |
|----------|-------|
| `MAX_WATCHLIST_SIZE` | 30 |
| `ENTRY_ZONE_WIDTH_PCT` | 3% |
| `APPROACH_ALERT_PCT` | 2% |

---

## Approval

| Variable | Value |
|----------|-------|
| `APPROVAL_EXPIRY_MARKET_HOURS` | 30 min |
| `APPROVAL_EXPIRY_MAX` | 4 hours |
| `PAPER_CHAT_APPROVAL` | Yes |
| `LIVE_REQUIRES_AUTH` | Yes |

---

## Scaling In

| Variable | Value |
|----------|-------|
| `SCALE_IN_MAX_ADDS` | 2 |
| `SCALE_IN_MIN_PROFIT_R` | 1.0R |
| `SCALE_IN_REGIME_REQUIRED` | RISK_ON, MODERATE |
