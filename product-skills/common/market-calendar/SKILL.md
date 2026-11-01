---
name: market-calendar
description: >
  Authoritative reference for NYSE/NASDAQ market hours, holidays, half days,
  FOMC meeting dates, options expiration cycles, extended hours policy, and
  the upcoming 23x5 trading transition. Provides calendar lookups for
  morning-briefing, end-of-day-review, and trade planning.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Calendar, Market-Hours, Holidays, FOMC, Swing-Trading]
    related_skills: [morning-briefing, end-of-day-review, draft-trade-plan, execute-entry]
---

# Market Calendar

**This skill provides calendar data for trading decisions. It does NOT
hardcode specific dates for future years — dates are fetched from
authoritative sources at runtime. The patterns and rules below are
stable references; actual dates must be verified each year.**

## Regular Market Hours

### Standard session (NYSE/NASDAQ):
- **Open**: 9:30 AM Eastern Time (ET)
- **Close**: 4:00 PM ET
- **Trading days**: Monday through Friday (excluding holidays)

### Pre-market session:
- **Broker**: 4:00 AM – 9:30 AM ET
- Orders: Limit orders only (no market or stop orders)
- Liquidity: Lower than regular session. Wider spreads.

### After-hours session:
- **Broker**: 4:00 PM – 8:00 PM ET
- Orders: Limit orders only
- Liquidity: Lower than regular session. Wider spreads.

### Altoguarda policy on extended hours:
- Bracket orders do NOT work in extended hours via the broker.
- The agent does NOT submit market or stop orders during extended hours.
- Limit orders in extended hours are used ONLY for:
  - Emergency exits of held positions (via `execute-exit`).
  - NOT for new entries.

## NYSE Holiday Schedule

The NYSE observes these holidays (market fully closed):

| Holiday | Typical date | Rule |
|---------|-------------|------|
| New Year's Day | January 1 | If Sunday → observed Monday |
| Martin Luther King Jr. Day | 3rd Monday in January | Always Monday |
| Presidents' Day | 3rd Monday in February | Always Monday |
| Good Friday | Friday before Easter | Variable date |
| Memorial Day | Last Monday in May | Always Monday |
| Juneteenth | June 19 | If weekend → nearest weekday |
| Independence Day | July 4 | If Sunday → observed Monday; if Saturday → observed Friday |
| Labor Day | 1st Monday in September | Always Monday |
| Thanksgiving | 4th Thursday in November | Always Thursday |
| Christmas | December 25 | If Sunday → observed Monday; if Saturday → observed Friday |

### How to get actual dates:
- Check market status (`/api/health/broker`) — shows `next_open` and `next_close`.
- the broker's calendar API endpoint provides the trading calendar.
- Do NOT rely on hardcoded date lists — verify at runtime.

## Early Close (Half) Days

The NYSE typically closes early (1:00 PM ET) on:
- Day before Independence Day (July 3, unless July 4 is on Monday)
- Day after Thanksgiving (Black Friday)
- Christmas Eve (December 24, unless Christmas is on Monday)

### Impact on trading:
- Shorter trading session means less liquidity in the afternoon.
- Do NOT submit new entries after 12:30 PM on half days.
- Stop-loss orders remain active during the shortened session.
- After the early close, there is NO after-hours session on half days.

## FOMC Meeting Schedule

The Federal Reserve's Federal Open Market Committee meets approximately
8 times per year. Meeting conclusions are released at 2:00 PM ET on the
final day.

### Pattern:
- Meetings are typically 2-day events (Tuesday-Wednesday).
- Scheduled roughly every 6 weeks.
- One meeting per quarter includes updated economic projections
  (the "dot plot" meeting — typically March, June, September, December).

### Impact on trading:
- **FOMC day volatility**: Markets often compress before the 2 PM release,
  then whipsaw after. This is not ideal for new entries.
- **Recommendation**: Do not enter new positions on FOMC announcement days.
  Wait until the next trading day for the dust to settle.
- **Existing positions**: Stop-loss orders should remain in place. The
  announcement may cause sharp moves that test stops.
- **Post-FOMC**: The day after an FOMC announcement often reverses the
  initial reaction. Be cautious with new entries for 1-2 days.

### How to get actual dates:
- The Federal Reserve publishes the schedule at federalreserve.gov.
- Check financial calendars via momentum-mcp for upcoming FOMC dates.
- Do NOT hardcode FOMC dates — they are published annually and can
  change (emergency meetings can be called at any time).

## Options Expiration Cycles

### Monthly options expiration:
- Third Friday of each month.
- Known as "OpEx" or "OPEX".

### Weekly options expiration:
- Every Friday for major stocks and ETFs.

### Quarterly options expiration ("Triple Witching" / "Quad Witching"):
- Third Friday of March, June, September, December.
- Stock options, stock index futures, stock index options, and single
  stock futures all expire simultaneously.
- Historically associated with higher volume and volatility.

### Impact on trading:
- **OpEx week**: Higher volatility, especially Thursday and Friday.
  Stocks near round-number strikes may experience "pinning" (gravitating
  toward the most active strike price).
- **Recommendation**: Be aware of OpEx but don't avoid trading entirely.
  If a stock is near a major options strike, expect erratic behavior
  on Thursday/Friday.
- **Quad witching**: Elevated volume and potential for unusual moves.
  Consider reducing new entries on these days.

## Earnings Season Windows

### Quarterly earnings reporting periods:
- **Q4 earnings**: Mid-January through mid-February
- **Q1 earnings**: Mid-April through mid-May
- **Q2 earnings**: Mid-July through mid-August
- **Q3 earnings**: Mid-October through mid-November

### Impact on trading:
- During earnings season, many stocks have binary event risk.
- The `analyze-catalysts` and `manage-position` skills handle
  earnings-specific decisions.
- Scan strategies may shift toward PEAD (Post-Earnings Announcement Drift)
  setups during earnings season.
- More opportunities but also more risk. Stay disciplined on position sizing.

## 23x5 Trading Transition

### Background:
Starting in late 2025 / 2026, major US exchanges are transitioning to
near-continuous trading (approximately 23 hours per day, 5 days per week).

### What changes:
- **Extended trading hours**: Trading from approximately 1:00 AM ET
  Sunday evening through 11:30 PM ET Friday.
- **Corporate action halts**: Stocks will still halt during the overnight
  session for corporate actions, splits, dividends (typically around
  the ex-date processing time).
- **Stop-loss behavior**: Stop orders could trigger during overnight
  sessions when liquidity is very thin, potentially resulting in poor fills.

### Altoguarda policy for 23x5:

Until the transition is fully understood and tested:
1. **Entry orders**: Submit ONLY during the regular session (9:30 AM - 4:00 PM ET).
2. **Protective orders**: Keep GTC stop-loss orders active. Accept that
   they may trigger during overnight sessions at suboptimal prices.
   This is preferable to being unprotected.
3. **Monitoring**: The morning briefing and end-of-day review check
   for overnight fills.
4. **Bracket orders**: Verify the broker's bracket order behavior in the
   23x5 environment. Bracket constraints may change.

### Config reference:
- `TRADING_HOURS_START`, `TRADING_HOURS_END` in CONFIG.md define the
  agent's active trading window. These may be updated when 23x5 is
  fully active and tested.

## Calendar Lookup Procedure

### For morning-briefing / end-of-day-review:

1. Check market status (`/api/health/broker`) to determine:
   - Is the market currently open?
   - When does it open/close today?
   - Is today a half day? (Check close time — 1:00 PM ET = half day.)

2. Check for known events today:
   - FOMC announcement? (financial calendar)
   - Options expiration? (3rd Friday check)
   - Earnings season activity? (earnings calendar)

3. Check tomorrow:
   - Is the market open tomorrow?
   - Any events scheduled?

### For draft-trade-plan:

1. Verify the planned entry day is a trading day.
2. Check GTC duration: will the order span any holidays?
3. Are there any events (FOMC, OpEx) within the expected holding period
   that should be factored into the plan?

### For weekend preparation:

1. Is Monday a market holiday?
2. Are there pre-market earnings on Monday for held positions?
3. Any macro events over the weekend (G7/G20 meetings, elections)?

## Output Format

When queried for calendar information:

```
calendar_lookup:
  query_date: date checked
  
  today:
    trading_day: true/false
    session_type: REGULAR | EARLY_CLOSE | HOLIDAY
    open_time: time ET
    close_time: time ET
    
  events_today:
    fomc: true/false
    opex: true/false
    earnings_season: true/false
    
  tomorrow:
    trading_day: true/false
    session_type: REGULAR | EARLY_CLOSE | HOLIDAY
    
  upcoming_events:
    next_holiday: date and name
    next_fomc: date
    next_opex: date
    next_earnings_season: start date
    
  notes:
    - any special considerations
```

## Verification

- Market hours are verified via `get_clock` (not assumed).
- Holiday dates are checked at runtime (not hardcoded for specific years).
- FOMC dates are fetched from financial calendars (not hardcoded).
- Half-day detection uses the close time from the broker API.
- 23x5 policy is conservative: regular session only for new entries.
- Options expiration awareness is included in trade planning.
