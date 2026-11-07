---
name: morning-briefing
description: >
  Produce a pre-market morning briefing for the trading session. Covers
  overnight developments, index futures, open position status, watchlist
  updates, economic calendar, and actionable items. Designed to run as a
  scheduled automation at 8:30 AM ET, one hour before the cash open.
  Uses the pre-run sections from morning-data.py. Do not curl or call Alpaca.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Morning-Briefing, Pre-Market, Daily-Routine, Swing-Trading]
    related_skills: [assess-market-regime, scan-market, manage-position, end-of-day-review, market-calendar, corporate-action-handler, reconcile-broker]
    blueprint:
      schedule: "30 8 * * 1-5"
      deliver: origin
      prompt: "Run the morning-briefing skill for today's pre-market session."
---

# Morning Briefing

**Timing, settlement, and calendar parameters (`MORNING_BRIEFING_TIME`,
`SETTLEMENT_CYCLE`, `EARNINGS_BLACKOUT_DAYS`, `FOMC_DAY_ENTRIES`) are in
`references/CONFIG.md`.**

This is the daily pre-market ritual. Run it Monday through Friday, 30-60
minutes before the US market opens (9:30 AM ET). The briefing should take
5 minutes to read and tell you exactly what needs attention today.

## Facts already loaded

`morning-data.py` has already loaded, from the web app: market clock, the
next week of the exchange calendar, SPY/QQQ/IWM quotes, regime, broker
session health, account, positions, open orders, the newest reconciliation
row, risk, watchlist, the Discover briefing (`earningsDays` on each name),
the Discover price-alert poll, and unread alerts.

Use those sections. Do not call curl, the terminal, Alpaca,
`get_historical_data`, `run_stock_screen`, `fetch_ticker_news`, or
`get_earnings_calendar`. If `earningsDays` is null, write that the date is
not on file. Do not invent a date. Report a broker authentication failure
only when Broker Health says `authenticated` is false, or the newest
reconciliation row has `positionsMatch` false.

## Briefing Structure

### Section 1 — Market Calendar and Session Check

Before anything else, confirm today is a trading day.

1. Read Market Clock and Exchange Calendar from the pre-run sections:
   - Is the market open today? (Skip briefing on holidays)
   - Is it a half-day? (Early close at 1:00 PM ET on some days)
   - Next market open and close times

2. Check economic calendar for:
   - FOMC announcement today? (Expect volatility at 2:00 PM ET)
   - Major economic data release? (Jobs report, CPI, GDP — pre-market)
   - Options expiration? (Monthly OPEX = 3rd Friday, increased volume/pinning)

Output:
```
📅 Today: [Day, Date]
🔔 Market: OPEN [9:30 AM - 4:00 PM ET] | HALF DAY [9:30 AM - 1:00 PM ET] | CLOSED
⚠️ Events: [FOMC at 2PM | CPI at 8:30AM | OPEX | None]
```

### Section 2 — Overnight and Pre-Market Context

Assess what happened while the market was closed.

1. Read Index Quotes and Regime from the pre-run sections:
   - SPY, QQQ, and IWM last price and change from the prior close
   - Say that pre-market volume is thin and does not change the plan by itself
2. Use the regime label and breadth fields already in the Regime section.
3. Overnight news is only what those sections contain. Do not invent headlines.

Output:
```
🌙 Overnight:
  SPY pre-market: +0.3% ($452.80)
  QQQ pre-market: +0.5% ($389.20)
  IWM pre-market: -0.1% ($198.50)
  Futures tone: [Bullish | Flat | Bearish]
  Key overnight: [One-line summary of most important development]
```

### Section 2b — Settlement and Buying Power Check

Check for settlement-related buying power restrictions:

1. Review account data (from context or `/api/portfolio/account`):
   - Note `cash`, `buying_power`, and `equity`.
   - If yesterday had exits, buying power may be reduced due to T+1
     settlement. The broker settles equity trades on T+1 (next business day).
   - If buying power is significantly lower than expected, check for
     unsettled trades.
2. Settlement impact on today:
   - Can you enter new positions today? (Sufficient settled cash?)
   - Any restrictions from pattern day trader rules?
3. If buying power is unexpectedly low, flag as an action item.

### Section 2c — Corporate Action Check

Check for corporate actions affecting held positions or watchlist:

1. For each held position, check via Equibles MCP or financial calendars:
   - Is today an ex-dividend date? The stock will open lower by the
     dividend amount. This is mechanical, NOT a stop-loss event. If your
     stop is tight, consider adjusting per `corporate-action-handler`.
   - Is a stock split effective today or this week? Verify share counts
     and stop prices after the split.
   - Any merger/acquisition developments?
2. For each watchlist entry:
   - Any upcoming corporate actions that change the setup thesis?
3. If an action is detected, reference `corporate-action-handler` for
   the full procedure.

Output:
```
🏦 Settlement: $[buying_power] available ($[unsettled] settling today)
📋 Corporate actions:
  [SYMBOL]: Ex-dividend today ($0.50/share). Stop adjusted? [Yes/No]
  No corporate actions today. ✅
```

### Section 3 — Open Position Status

For every open position, provide a quick status check.

1. Review open positions (from context or `/api/portfolio/positions`)
2. For each position, get the latest quote (from context or momentum-mcp)
3. Cross-reference with open orders (from context or `/api/orders?status=open`)

For each position:
```
📊 [SYMBOL]: [shares] shares @ $[entry]
  Yesterday close: $[close] ([+/-]% from entry, [X.X]R)
  Pre-market: $[pre-mkt] ([change from close])
  Stop: $[stop] ([distance]% away)
  Target: $[target] ([distance]% away)
  Days held: [N] of [max]
  ⚠️ Alerts: [Approaching stop | Extended | Earnings in N days | None]
```

### Section 4 — Watchlist Check

Review stocks from the most recent scan-market watchlist **and** the Alerts
Watchlist tab (`/watchlist`) if present. Do **not** confuse this with Discover
Qualified (see Section 4b).

1. For each watchlist candidate, get the pre-market or prior close quote
2. Check if any are now at their entry levels
3. Check if any have been invalidated (broke below stop level)

```
👀 Watchlist:
  [SYMBOL]: Was waiting for pullback to $52. Now at $52.30. APPROACHING ENTRY.
  [SYMBOL]: Setup invalidated — broke below $48 support yesterday.
  [SYMBOL]: Holding above entry zone. Still valid. Watch today.
```

### Section 4b — Discover Pipeline Changes (required)

Pull Discover state via `GET $ALTOGUARDA_API_URL/api/discover/briefing` (header
`x-api-key: $ALTOGUARDA_API_KEY`) or summarize from `GET /api/discover/candidates`.

Report:
1. **Counts:** Qualified → On Deck → Actionable
2. **New Qualified** (last ~48h)
3. **Approaching pivot** (within 15%)
4. **Deteriorating / invalidated**
5. **Earnings risk** (≤7 days) on pipeline names

```
📡 Discover Pipeline:
  Qualified N → On Deck M → Actionable K
  New: [SYMBOL …]
  Near pivot: [SYMBOL ±X%]
  Deteriorating: [SYMBOL — reason]
  Earnings ≤7d: [SYMBOL Nd]
```

The pre-run script already polled Discover price alerts. Use that section.
Do not call the poll endpoint yourself.

### Section 4c — Risk Posture

Assess the portfolio's risk state using the Risk Summary, Risk Events,
and Stress Test sections from the pre-run data.

1. **Portfolio heat**: Current heat vs regime limit. How much room for
   new trades? If heat is >80% of limit, flag as constrained.
2. **Drawdown trajectory**: Current drawdown from peak. Is it improving
   (recovering) or worsening? Compare against the pause threshold (6%)
   and hard stop (10%).
3. **Circuit breaker status**: Are any breakers in WARNING or TRIGGERED?
   If triggered, new entries are blocked — note this explicitly.
4. **Buying power**: Available cash and unsettled funds. Any settlement
   constraints on entries today?
5. **Next trade budget**: What's the max risk $ for a single new trade at
   the current regime? How many shares at a typical $50-150 stock?
6. **Stress check**: If all stops triggered, what's the max portfolio loss?
   If the market drops 5%, what's the estimated impact?
7. **Recent risk events**: Gate blocks, breaker trips, regime changes in
   the last 24h. Pattern of blocks suggests the portfolio is at capacity.

Output:
```
🛡️ Risk Posture:
  Heat: [X.X]% of [Y.Y]% limit ([Z] slots open of [N] max)
  Drawdown: [X.X]% from peak (pause at 6%, stop at 10%)
  Breakers: [All OK | WARNING: Daily Loss | TRIGGERED: Heat]
  Buying power: $[amount] available ($[unsettled] settling)
  Next trade budget: $[amount] risk ([X.X]% of equity)
  Stress: All-stops-hit = -$[amount] (-[X.X]%), Market -5% = -$[amount]
  Recent events: [N gate blocks, M breaker warnings in last 24h | Clean]
```

### Section 5 — Quick Regime Update

Run a lightweight version of assess-market-regime (don't re-do the full analysis
unless yesterday's regime was borderline).

Check:
- SPY trend relative to key MAs (above/below 21, 50, 200)
- Any change from yesterday's regime classification?
- VIX level and direction

```
🌡️ Regime: [RISK_ON | RISK_MODERATE | RISK_CAUTIOUS | RISK_OFF]
  Change from yesterday: [No change | Upgraded from X | Downgraded from X]
  SPY vs 21 EMA: [Above +1.2% | At | Below -0.5%]
  VIX: [level] ([up/down from yesterday])
  Max new positions today: [N]
```

### Section 6 — Earnings Calendar for Holdings and Watchlist

Check earnings dates for everything you own or are watching.

1. Read `earningsDays` on Discover briefing rows and on watchlist rows
2. If the field is null, the date is not on file. Do not invent one.

```
📆 Earnings this week:
  [SYMBOL] (HOLDING): Reports [date] [BMO/AMC]. Action: [Exit before | Hold | N/A]
  [SYMBOL] (WATCHLIST): Reports [date]. Action: [Do not enter until after]
  No holdings report this week. ✅
```

### Section 7 — Action Items

Summarize what needs to happen today, ordered by priority.

Priority levels:
- 🔴 **URGENT**: Unprotected position, stop missing, earnings today on a holding
- 🟡 **ACTION**: Entry approaching on a watchlist stock, time stop expiring,
  trailing stop adjustment needed
- 🟢 **WATCH**: Regime change possible, stock approaching key level, catalyst pending
- ⚪ **INFO**: General market context, sector rotation, no action needed

```
Today's actions:
  🔴 [SYMBOL]: Stop order not confirmed — verify immediately at open
  🟡 [SYMBOL]: Approaching entry at $52. Be ready to submit if setup confirms.
  🟡 [SYMBOL]: Day 9 of 10-day time stop. Exit at market if not profitable by close.
  🟢 [SYMBOL]: VIX rising, watch for regime downgrade if SPY loses 21 EMA.
  ⚪ Broad market: Slight pre-market strength. No change to regime or plan.
```

### Section 8 — What NOT to Do Today

This is a discipline check. Remind yourself:

- Do not chase stocks that gapped up without a plan
- Do not enter new trades if portfolio heat is at the limit
- Do not move stops down on losing positions
- Do not add to losing positions
- Do not trade on FOMC / major data release days unless the plan was set before the event
- If there are no setups, doing nothing is the correct action

## Delivery

The briefing should be delivered 30-60 minutes before market open to give
time to review and set up any orders.

Delivery channels (in order of priority):
1. Terminal/CLI output (always)
2. Telegram or Discord message (if configured via Hermes gateway)
3. Saved to daily briefing file for reference

## Timing

| Time (ET) | Action |
|-----------|--------|
| 8:00-8:30 AM | Briefing generated (scheduled via Hermes blueprint) |
| 8:30-9:00 AM | Human reviews briefing |
| 9:00-9:15 AM | Pre-market: verify watchlist stocks at entry levels |
| 9:30 AM | Market open: execute any pre-planned orders |
| 9:30-10:00 AM | First 30 minutes: observe, don't chase. Wait for open range. |
| 10:00 AM+ | Evaluate: did the open confirm or deny the morning thesis? |

## Weekend Briefing (Friday Close Summary)

On Friday after close (or Saturday morning), produce a weekly summary:

- Week's P&L (realized and unrealized)
- Positions carried into the weekend with stops
- Next week's earnings calendar for holdings
- Weekend gap risk assessment
- Regime status heading into next week

## Pitfalls

- **Information overload**: The briefing should be scannable in 5 minutes.
  Don't dump 20 charts and 50 data points. Prioritize what's actionable.
- **Pre-market prices misleading**: Pre-market volume is thin. A stock showing
  +3% pre-market on 500 shares may open flat. Don't react to thin pre-market moves.
- **FOMO from overnight moves**: "I should have bought NVDA" is not an action item.
  Only evaluate opportunities that meet the full scan-market criteria.
- **Over-planning**: Having 10 "what-if" scenarios for today is paralysis, not
  preparation. Focus on: What do I own? Is my protection in place? Is anything
  at an entry level?

## Persistence / Writeback

Do not call `curl`, the terminal tool, or `execute_code` to POST this
briefing or an alert. Unattended cron runs block that call, and the
dashboard then stays empty. End the reply with the fences below and
nothing after the briefing fence. The scheduler script
`publish-briefings.py` POSTs them to `/api/briefings` and `/api/alerts`.

Put urgent alerts in an `alerts` fence first. Omit the fence when there
is nothing urgent. `severity` is `CRITICAL`, `WARNING`, or `INFO`.
`category` is `TRADE`, `RISK`, `DATA`, `SYSTEM`, or `WATCHLIST`.

```alerts
[
  {
    "severity": "WARNING",
    "category": "RISK",
    "title": "Stop not confirmed",
    "message": "SYMBOL has no broker stop.",
    "symbol": "SYMBOL"
  }
]
```

The briefing fence is one JSON object. `type` is `MORNING`. `targetDate`
is `YYYY-MM-DD`. `sections` is a non-empty array of `{title, content, status}`.
`status` is `OK`, `WARNING`, or `CRITICAL`. `actionItems` is an array of
strings. Section content is plain text, not a placeholder.

```briefing
{
  "type": "MORNING",
  "targetDate": "2026-11-06",
  "regime": "RISK_ON | RISK_MODERATE | RISK_CAUTIOUS | RISK_OFF",
  "summary": "One-sentence summary of the briefing",
  "sections": [
    {"title": "Market Calendar", "content": "Cash session and today's events.", "status": "OK"},
    {"title": "Pre-Market Context", "content": "Overnight tone and what it does not change.", "status": "OK"},
    {"title": "Position Review", "content": "Each open position, stop, and R.", "status": "OK"},
    {"title": "Watchlist", "content": "Names at a planned level, and setups that died.", "status": "OK"},
    {"title": "Risk Posture", "content": "Heat, drawdown, breakers, buying power, stress.", "status": "OK"},
    {"title": "Regime Assessment", "content": "Buy or no-buy, and the max new positions.", "status": "OK"},
    {"title": "Action Plan", "content": "What to do and what not to do today.", "status": "OK"}
  ],
  "actionItems": ["Stay flat if nothing is at a planned level."]
}
```

## Verification

- Market calendar was checked and the briefing notes the correct trading hours.
- Every open position is listed with current protection status.
- Earnings dates are checked for all holdings and watchlist stocks.
- Action items are prioritized by urgency (red/yellow/green).
- The briefing was generated within 90 minutes of market open.
- Pre-market data timestamps are noted (they're thin and may not persist).
- The reply ends with one `briefing` fence and no terminal or curl call.
- Urgent conditions are in a preceding `alerts` fence, or the fence is omitted.
