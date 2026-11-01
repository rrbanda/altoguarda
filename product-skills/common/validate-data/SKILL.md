---
name: validate-data
description: >
  Gate that verifies data quality, freshness, and source health before any
  trading decision. Defines staleness thresholds per data type, monitors
  MCP server health, cross-validates quotes across sources, and specifies
  fallback behavior when data is degraded. No order may be submitted when
  data quality is below PASS. Called by execute-entry, scan-market,
  assess-market-regime, and morning-briefing.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Data-Quality, Validation, Freshness, MCP, Swing-Trading]
    related_skills: [execute-entry, scan-market, assess-market-regime, morning-briefing, reconcile-broker]
---

# Validate Data

**Per AGENTS.md rule #4: "Fail closed when quotes, permissions, execution
state, portfolio data, risk inputs or account identity are uncertain.
Never assume a stop guarantees a fill price."**

**Per the threat model: "Source validation, freshness threshold, cross-checks"
must gate all trading decisions. Per the architecture: market data ingestion
is a separate bounded context responsible for quality and normalization.**

**Core rule: when in doubt about data, block new exposure. Stale data is
more dangerous than no data — stale data looks real.**

## Data Quality Levels

| Level | Meaning | Trading allowed? |
|-------|---------|-----------------|
| `PASS` | All sources fresh, consistent, healthy | Yes |
| `DEGRADED` | Some non-critical sources stale or unavailable | Yes, with caution — limited to liquid names |
| `STALE` | Critical data sources are stale beyond threshold | NO new entries. Existing positions monitored on best-effort. |
| `UNAVAILABLE` | Primary data sources unreachable | NO trading. Emergency monitoring only. |

## Freshness Thresholds by Data Type

All thresholds reference CONFIG.md variables.

### Real-time data (quotes, order status)

| Data type | Source | Freshness threshold | Used by |
|-----------|--------|-------------------|---------|
| Latest quote (bid/ask) | `get_stock_latest_quote` (momentum-mcp) | `DATA_QUOTE_MAX_AGE_SEC` (60 sec during market hours) | execute-entry, manage-position |
| Order status | order status API (`/api/orders/{id}`) | `DATA_ORDER_STATUS_MAX_AGE_SEC` (30 sec) | execute-entry, reconcile-broker |
| Account balance | account API (`/api/portfolio/account`) | `DATA_ACCOUNT_MAX_AGE_SEC` (120 sec) | risk-sizing, execute-entry |
| Market clock | market status API (`/api/health/broker`) | `DATA_CLOCK_MAX_AGE_SEC` (300 sec) | morning-briefing, execute-entry |

### Near-real-time data (bars, technicals)

| Data type | Source | Freshness threshold | Used by |
|-----------|--------|-------------------|---------|
| Daily bars (OHLCV) | `get_stock_bars` (momentum-mcp) | `DATA_BARS_MAX_AGE_MIN` (15 min during market hours) | evaluate-setup, scan-market |
| Technical indicators | momentum-mcp `analyze_technicals` | `DATA_TECHNICALS_MAX_AGE_MIN` (30 min) | evaluate-setup, assess-market-regime |
| Market breadth | momentum-mcp `scan_market_breadth` | `DATA_BREADTH_MAX_AGE_MIN` (60 min) | assess-market-regime |

### Delayed data (fundamentals, filings, calendar)

| Data type | Source | Freshness threshold | Used by |
|-----------|--------|-------------------|---------|
| Earnings calendar | momentum-mcp `get_earnings_calendar` | `DATA_EARNINGS_MAX_AGE_HOURS` (24 hours) | analyze-catalysts, morning-briefing |
| SEC filings | Equibles / momentum-mcp | `DATA_FILINGS_MAX_AGE_HOURS` (24 hours) | analyze-catalysts |
| News | momentum-mcp `fetch_ticker_news` | `DATA_NEWS_MAX_AGE_HOURS` (4 hours) | analyze-catalysts, morning-briefing |
| Fundamentals | Equibles / Finviz | `DATA_FUNDAMENTALS_MAX_AGE_HOURS` (24 hours) | analyze-catalysts |

### Outside market hours

When the market is closed, quote freshness is measured from the last
trading session close, not from "now":
- A quote from 4:00 PM Friday is still fresh at 8:00 AM Monday for
  pre-market planning purposes.
- But that same quote is STALE if used for order submission at 9:35 AM
  Monday — a fresh quote must be fetched.

## Step 1 — MCP Server Health Check

Before fetching data, verify each MCP server is responsive:

### Health check procedure:

For each required MCP server, make a lightweight call:

| MCP Server | Health check call | Expected result |
|------------|------------------|-----------------|
| Trading system | `/api/health/broker` | Returns timestamp and market status |
| momentum-mcp | `get_momentum_pulse` or `analyze_technicals` for SPY | Returns indicator data |
| Equibles MCP | Basic fundamentals query | Returns data |
| Finviz MCP | Basic screener query | Returns data |

### Health status:

| Status | Meaning | Action |
|--------|---------|--------|
| `HEALTHY` | Responds within 5 seconds with valid data | Normal operations |
| `SLOW` | Responds but takes 5-15 seconds | Usable, log for monitoring |
| `TIMEOUT` | No response within 15 seconds | Mark as unavailable, use fallback |
| `ERROR` | Returns error response | Mark as unavailable, use fallback |
| `STALE_RESPONSE` | Responds but data timestamps are old | Mark as degraded |

### Critical vs optional MCP servers:

| Server | Criticality | If unavailable |
|--------|------------|----------------|
| Trading system | CRITICAL | NO trading possible. Cannot check account, positions, or submit orders. |
| momentum-mcp | IMPORTANT | Scans and technicals degraded. Can still trade based via the broker data and existing plans. |
| Equibles MCP | OPTIONAL | Catalyst analysis degraded. Can still trade without deep fundamentals. |
| Finviz MCP | OPTIONAL | Screening alternative lost. Other scanners still work. |

## Step 2 — Data Freshness Validation

When a skill requests data, validate the response:

### For each data fetch:

1. Extract the timestamp from the response (varies by MCP tool):
   - Broker quotes: `timestamp` field in the quote object.
   - Broker bars: `timestamp` of the most recent bar.
   - momentum-mcp: check the response metadata for observation time.

2. Calculate age: `current_time - data_timestamp`.

3. Compare to the freshness threshold for this data type.

4. If fresh (age < threshold): PASS. Use the data.

5. If stale (age > threshold):
   - Log the staleness: source, data type, expected freshness, actual age.
   - Retry once (the source may have just recovered).
   - If still stale after retry: mark as STALE.

### Special case: market hours vs after hours

- During regular market hours (9:30 AM - 4:00 PM ET): strict freshness.
- After hours / pre-market: relaxed freshness for planning purposes,
  strict freshness for any order submission.
- Weekends: Friday close data is acceptable for Saturday/Sunday analysis.

## Step 3 — Cross-Source Validation

When the same data is available from multiple sources, cross-validate:

### Quote cross-validation:

If both broker and momentum-mcp provide quotes for the same symbol:
- Compare bid/ask midpoints.
- If difference > `DATA_CROSS_SOURCE_MAX_DIVERGENCE_PCT` (CONFIG.md, default 1%):
  - One source may be stale or incorrect.
  - Use the source with the MORE RECENT timestamp.
  - Log the divergence for investigation.
  - If divergence > 5%: mark data quality as STALE for this symbol.
    Something is wrong. Do not trade until resolved.

### Volume cross-validation:

- Compare daily volume from the broker bars to momentum-mcp.
- Large discrepancies may indicate the data provider hasn't updated.
- Volume discrepancies are less critical than price discrepancies.

### Regime cross-validation:

- `assess-market-regime` uses multiple breadth and trend inputs.
- If breadth data from momentum-mcp contradicts SPY price trend from
  the broker (e.g., breadth says bullish but SPY is below 200 MA), flag
  the inconsistency for manual review.

## Step 4 — Produce Data Quality Report

After all checks, produce a summary:

```
data_quality_report:
  timestamp: when this check ran
  trigger: PRE_ORDER | PRE_SCAN | PERIODIC | STARTUP
  
  overall_status: PASS | DEGRADED | STALE | UNAVAILABLE
  
  mcp_servers:
    broker:
      status: HEALTHY | SLOW | TIMEOUT | ERROR
      last_response_ms: latency
      last_data_timestamp: freshness
    momentum_mcp:
      status: HEALTHY | SLOW | TIMEOUT | ERROR
      last_response_ms: latency
      last_data_timestamp: freshness
    equibles:
      status: HEALTHY | SLOW | TIMEOUT | ERROR | NOT_CONFIGURED
    finviz:
      status: HEALTHY | SLOW | TIMEOUT | ERROR | NOT_CONFIGURED
      
  data_freshness:
    quotes: FRESH | STALE (age: X seconds)
    bars: FRESH | STALE (age: X minutes)
    technicals: FRESH | STALE (age: X minutes)
    breadth: FRESH | STALE (age: X minutes)
    fundamentals: FRESH | STALE (age: X hours)
    
  cross_validation:
    quote_divergence: within tolerance / DIVERGENT (X%)
    
  trading_allowed: true / false
  degraded_capabilities: list of skills affected
  
  recommendations:
    - any actions needed (e.g., "momentum-mcp returning stale breadth data")
```

## Integration with Other Skills

### execute-entry (pre-order validation):

Before submitting any order, `execute-entry` calls `validate-data`:
1. Run a PRE_ORDER check focused on the specific symbol.
2. Quote freshness must be PASS (within `DATA_QUOTE_MAX_AGE_SEC`).
3. Account data must be PASS.
4. Overall status must be PASS or DEGRADED (not STALE or UNAVAILABLE).
5. If DEGRADED: log the degradation but allow the order if the specific
   symbol's quote is fresh.

### scan-market (pre-scan validation):

Before running scans:
1. Run a PRE_SCAN check for the screening data sources.
2. momentum-mcp must be at least DEGRADED (not UNAVAILABLE).
3. If STALE: scanning will produce unreliable results. Skip and retry later.

### assess-market-regime (regime validation):

Before classifying the regime:
1. SPY/QQQ/IWM quotes must be FRESH.
2. Breadth data must be within `DATA_BREADTH_MAX_AGE_MIN`.
3. If breadth is STALE: use a conservative regime (assume CAUTIOUS) until
   fresh breadth data is available.

### morning-briefing (daily check):

The morning briefing runs a full data quality check as its first section.
If any critical sources are UNAVAILABLE, the briefing warns prominently.

## Fallback Behavior

| Scenario | Fallback |
|----------|----------|
| Trading system down | NO trading. All operations blocked. Alert human. |
| momentum-mcp down | Use broker-only data (quotes, bars). No scans or technicals. Existing positions managed with price-only monitoring. |
| Equibles down | Skip fundamental analysis. Note in briefing. |
| Finviz down | Skip Finviz-specific screens. Other scanners still work. |
| All sources return stale data | Market may be closed or experiencing a widespread outage. Check `get_clock` for market status. If market is open and data is stale: BLOCK all trading. |

## Scheduled Health Monitoring

Run periodic health checks during market hours:

| Check | Frequency | Purpose |
|-------|-----------|---------|
| Full health check | Every 30 minutes during market hours | Catch degradation early |
| Quote freshness spot check | Before every order | Ensure data is current |
| MCP server ping | Every 15 minutes | Detect outages |
| **SPY canary heartbeat** | **Every 30 seconds** | **Detect silent data death** |

Store health history in Hermes memory:
- `data_quality:last_check` — most recent report
- `data_quality:history:<date>` — daily health summary

## Silent Data Death Detection (GAP-O6)

**The #1 killer of automated trading systems: the connection shows
"connected" but data stopped flowing. The system makes decisions based
on stale data or simply stops scanning while appearing healthy.**

### SPY canary pattern

Always subscribe to SPY quotes, even if not trading it. SPY is the
most liquid US equity ETF — if SPY quotes stop arriving, the data
feed is dead.

```
Monitor loop (every 30 seconds during market hours):

  spy_last_quote_age = now() - last_spy_quote_timestamp

  IF spy_last_quote_age < 30 seconds:
    → Data feed is ALIVE. Continue.

  IF spy_last_quote_age >= 30 and < 120 seconds:
    → WARNING. Log it. Increment miss counter.

  IF spy_last_quote_age >= 120 seconds:
    → Data feed is DEAD. Take action:
      1. Block all new entries immediately
      2. Attempt IB Gateway reconnect
      3. Wait 30 seconds for recovery
      4. If recovered: verify all subscriptions, request fresh quotes
      5. If NOT recovered: CRITICAL alert via watchdog
      6. Existing stop-loss orders remain active at broker (they don't need us)
```

### What "silent death" looks like in practice

- WebSocket connection shows `OPEN` (TCP alive, app-layer dead)
- Last quote timestamp freezes but no error event fires
- Health check for "connection alive" passes — it checks TCP, not data
- System believes data is "current" because it hasn't received a disconnect

### Post-recovery checklist

```
After data feed recovers:
  1. Verify ALL symbol subscriptions are active (some may have dropped)
  2. Request fresh quotes for every monitored symbol
  3. Check for price gaps during the outage:
     - If any open position moved significantly: alert human
     - If a stop level was crossed during outage: verify broker auto-filled
  4. Log the outage: start time, end time, duration, symbols affected
  5. Resume normal operations only after data is confirmed FRESH
```

## Verification

- Freshness thresholds are checked for every data point used in decisions.
- MCP server health is verified before relying on their data.
- Cross-source divergence is detected and logged.
- Trading is blocked when data quality is STALE or UNAVAILABLE.
- Fallback behavior activates gracefully (no crashes, clear messaging).
- Data quality report is available to all downstream skills.
- No order was submitted with stale quote data.
