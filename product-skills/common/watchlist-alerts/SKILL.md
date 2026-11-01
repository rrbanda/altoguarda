---
name: watchlist-alerts
description: >
  Maintain a persistent watchlist of setups identified by scan-market and
  evaluate-setup. Monitor price levels, alert when stocks enter buy zones,
  deduplicate and throttle notifications, and provide scheduled watchlist
  summaries. Uses Hermes persistent memory for watchlist state.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Watchlist, Alerts, Monitoring, Swing-Trading]
    related_skills: [scan-market, evaluate-setup, draft-trade-plan, morning-briefing]
    blueprint:
      schedule: "*/15 14-20 * * 1-5"
      deliver: origin
      prompt: "Check watchlist price alerts during market hours."
---

# Watchlist Alerts

**A setup found today may not be tradeable today. The watchlist bridges
the gap between discovery and action.**

## Watchlist Structure

Each watchlist entry contains:

```
watchlist_entry:
  symbol: ticker
  added_date: when first added
  setup_type: PULLBACK | VCP | BREAKOUT | PEAD | RS_LEADER | CANSLIM
  current_stage: Stage 2 confirmed
  
  entry_zone:
    buy_point: pivot / trigger price
    buy_zone_low: buy_point (exact)
    buy_zone_high: buy_point × (1 + ENTRY_ZONE_WIDTH_PCT from CONFIG.md)
    
  key_levels:
    support_1: nearest support
    support_2: secondary support
    resistance: next resistance
    stop_level: planned stop-loss price
    
  volume_signature:
    avg_volume_50d: baseline
    recent_volume_trend: contracting / expanding / neutral
    dry_up_confirmed: true/false (for VCP)
    
  catalyst_dates:
    earnings_date: if known
    ex_dividend_date: if applicable
    
  alert_config:
    price_alerts: list of price levels with alert type
    volume_alert: true/false (alert on unusual volume)
    cooldown_minutes: minimum time between alerts for this symbol
    last_alert_time: timestamp of last alert sent
    
  status: WATCHING | IN_ZONE | EXPIRED | TRIGGERED | REMOVED
  expiry_date: when to auto-remove (default: added_date + 30 days)
  notes: free text observations
```

## Watchlist Operations

### Add to watchlist

When `evaluate-setup` scores a setup as actionable but conditions aren't
yet ideal for entry (e.g., waiting for volume contraction, pullback not
complete, breakout not triggered):

1. Create the entry with all fields from the evaluation.
2. Set the entry zone based on the pattern type:
   - **VCP/Breakout**: Buy point = pivot price. Zone = pivot to pivot + `ENTRY_ZONE_WIDTH_PCT`.
   - **Pullback**: Buy point = reversal confirmation level. Zone = current support to reversal trigger.
   - **PEAD**: Buy point = next day's expected open range.
3. Set default alerts: approach alert at 2% below buy point, zone entry alert at buy point.
4. Set expiry based on pattern: VCP patterns get longer (30 days), pullbacks shorter (10 days).
5. Persist to Hermes memory with key `watchlist:<symbol>`.

### Remove from watchlist

Remove when:
- The setup has expired (pattern broke down, too much time passed).
- The trade was entered (moved to active positions).
- The thesis is invalidated (broke below support, regime changed).
- Manual removal by the user.

Update Hermes memory: delete `watchlist:<symbol>`.

### Update watchlist entry

Update when:
- Price levels change (new support formed, pivot adjusted).
- Volume signature changes (dry-up confirmed, unusual volume).
- Catalyst dates change (earnings date moved).
- Stage changes (confirmed stage 2 breakout).

## Alert Types and Triggers

### Price approach alert
- Triggered when price comes within 2% of the buy point.
- Purpose: heads-up to start preparing a trade plan.
- Severity: INFO.
- Example: "AAPL is at $194.50, approaching buy zone at $196.00 (0.8% away)."

### Entry zone alert
- Triggered when price enters the buy zone (between buy_zone_low and buy_zone_high).
- Purpose: time to act — evaluate final conditions and draft a trade plan.
- Severity: ACTION_REQUIRED.
- Example: "AAPL entered buy zone at $196.20 (buy point: $196.00). Volume: 1.3x average. Evaluate for entry."

### Breakout alert
- Triggered when price moves above buy_zone_high on above-average volume.
- Purpose: the move is starting without you. Evaluate if still actionable.
- Severity: ACTION_REQUIRED.
- Example: "AAPL broke above buy zone at $199.00 on 2.1x volume. May be extended."

### Volume spike alert
- Triggered when intraday volume exceeds 2x the 50-day average (annualized to time of day).
- Purpose: something is happening. Check news and price action.
- Severity: INFO.
- Example: "AAPL volume spike: 2.5x average at 11:30 AM. Price at $195.50 (+1.2%)."

### Breakdown alert
- Triggered when price falls below the stop_level on the watchlist entry.
- Purpose: the setup is dead. Remove from watchlist.
- Severity: INFO.
- Action: auto-change status to EXPIRED.
- Example: "AAPL broke below support at $185.00. Setup invalidated. Removing from watchlist."

### Earnings proximity alert
- Triggered when earnings date is within `EARNINGS_CAUTION_DAYS` (CONFIG.md).
- Purpose: if you haven't entered yet, the earnings event changes the risk profile.
- Severity: WARNING.
- Example: "AAPL earnings in 5 days. Consider waiting until after the report."

## Alert Deduplication and Throttling

- Each symbol has a `cooldown_minutes` setting (default: 60 minutes from CONFIG.md).
- After an alert fires, no identical alert type fires for that symbol
  until the cooldown expires.
- Exception: ACTION_REQUIRED alerts are never throttled — they always deliver.
- If price enters the zone, leaves, and re-enters, a new alert fires
  (the zone transition resets the cooldown).
- Maximum alerts per symbol per day: 10 (to prevent alert fatigue from
  choppy price action near the buy point).

## Notification Delivery

Deliver alerts through Hermes notification channels:
- Primary: Telegram message (or configured delivery channel).
- Content: symbol, current price, alert type, one-line context, and
  the recommended next action.
- Do NOT include account details, position sizes, or dollar amounts in
  notifications (security: no sensitive data in external channels).

## Scheduled Watchlist Summary

### Market hours check (every 15 minutes, 9:30 AM – 4:00 PM ET)

Quick scan of all WATCHING entries:
- Fetch latest quotes for all watchlist symbols (batch if possible).
- Evaluate alert conditions.
- Fire any triggered alerts.
- Update distance-to-buy-point for each entry.

### End of day watchlist review (part of end-of-day-review)

For each watchlist entry:
- Update the daily close price and volume.
- Check if the setup is still valid (key levels intact, pattern developing).
- Mark expired entries for removal.
- Produce summary: "X entries watching, Y approaching zone, Z expired today."

### Weekend watchlist maintenance

On Saturday morning:
- Review all entries for the past week's price action.
- Remove entries where the pattern has broken down.
- Note any entries that are now in the buy zone for Monday preparation.
- Check for any catalyst dates in the coming week.

## Watchlist Capacity

- Maximum watchlist entries: 30 (from CONFIG.md `MAX_WATCHLIST_SIZE`).
- If at capacity and a new high-quality setup is found, evaluate and
  remove the weakest existing entry (oldest, furthest from zone, or
  pattern deteriorating).
- Ranking for removal: EXPIRED first, then lowest evaluation score,
  then oldest entry.

## Persistence

All watchlist data is stored in Hermes persistent memory:
- Key pattern: `watchlist:<symbol>` for individual entries.
- Key: `watchlist:_index` for the list of all symbols being watched.
- Key: `watchlist:_last_check` for the last alert check timestamp.

## Persistence / Writeback

When a watchlist alert fires, persist it to the web dashboard so it appears
in the Alerts feed and Risk tab.

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/alerts`
**Auth:** `x-api-key: $ALTOGUARDA_API_KEY`

```json
{
  "severity": "INFO | WARNING",
  "category": "WATCHLIST",
  "title": "Buy Zone Alert: SYMBOL",
  "message": "SYMBOL is X% from buy point at $Y. Setup: Z. Quality: good/weak.",
  "symbol": "TICKER"
}
```

Use `severity: "WARNING"` when the symbol is IN_ZONE (very close to entry),
`severity: "INFO"` when APPROACHING. For breakdown alerts (setup invalidated),
use `severity: "INFO"` with `category: "WATCHLIST"`.

Also update the watchlist in the web app if a persistent endpoint exists:

**Endpoint:** `POST $ALTOGUARDA_API_URL/api/watchlist`
```json
{
  "symbol": "TICKER",
  "action": "add | update | remove",
  "setupType": "VCP | PULLBACK | BREAKOUT | PEAD",
  "buyPoint": 196.00,
  "status": "WATCHING | IN_ZONE | EXPIRED | TRIGGERED",
  "notes": "Current assessment"
}
```

## Verification

- Watchlist entries include all required fields (entry zone, key levels, alerts).
- Alert cooldowns are being respected (no duplicate alerts within window).
- Expired entries are cleaned up within 24 hours.
- Every WATCHING entry has at least a price approach and zone entry alert.
- Notifications contain no sensitive account data.
- Watchlist size does not exceed `MAX_WATCHLIST_SIZE`.
- **Alerts were POSTed to `/api/alerts` for each triggered alert.**
- **Watchlist changes were POSTed to `/api/watchlist`.**
