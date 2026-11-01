---
name: configure-notifications
description: >
  Set up and manage notification delivery channels, per-category preferences,
  quiet hours, escalation chains, and delivery testing. Ensures urgent alerts
  reach the user immediately while routine updates respect preferences.
  Enforces data masking for external channels per security requirements.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Notifications, Alerts, Configuration, Delivery, Swing-Trading]
    related_skills: [watchlist-alerts, emergency-procedures, morning-briefing, end-of-day-review]
---

# Configure Notifications

**Alert throttling parameters (`ALERT_COOLDOWN_MINUTES`,
`ALERT_MAX_PER_SYMBOL_PER_DAY`, `APPROACH_ALERT_PCT`) are in
`references/CONFIG.md`.**

**Per notifications.md: "Urgent events bypass normal recommendation frequency
caps but remain deduplicated by event ID. Notifications must include
environment (PAPER/LIVE), event timestamp, account alias and actionable
deep link. Sensitive account data must be masked."**

## Notification Categories

### Category 1 — URGENT (never delayed)

| Event | Example |
|-------|---------|
| Unprotected position | "AAPL: 50 shares with no stop-loss confirmed" |
| Unknown broker state | "Order ar-xxx: status UNKNOWN after 60 seconds" |
| Live risk violation | "Portfolio heat 3.5% exceeds RISK_ON limit 3.0%" |
| Credential failure | "broker API authentication failed" |
| Reconciliation critical mismatch | "Broker shows position in MSFT, local records don't" |
| Daily loss limit triggered | "Daily P&L: -2.1%, limit -2.0%. New entries blocked." |
| Emergency procedure activated | "Kill switch activated. All entry orders cancelled." |

**Delivery**: ALL channels simultaneously. Bypass quiet hours.
Deduplicate by event ID (same event won't fire twice in 5 minutes).

### Category 2 — IMPORTANT (timely but not emergency)

| Event | Example |
|-------|---------|
| Approval request | "Trade plan for AAPL ready for approval (expires in 30 min)" |
| Entry fill | "Bought 41 AAPL at $196.20. Stop: $190.00. Target: $208.00." |
| Protective exit filled | "MSFT stop-loss triggered at $378.50. Loss: -0.8R." |
| Take-profit filled | "NVDA target hit at $520.00. Gain: +2.3R." |
| Order rejected | "AAPL entry rejected: insufficient buying power" |
| Watchlist entry zone alert | "GOOGL entered buy zone at $172.50" |
| Regime change | "Market regime downgraded: RISK_ON → MODERATE" |

**Delivery**: Primary channel. Respect quiet hours (queue for delivery
after quiet period ends). Deduplication: 15 minutes per event type.

### Category 3 — ROUTINE (batch-friendly)

| Event | Example |
|-------|---------|
| Morning briefing | "Morning briefing ready. 3 positions, 2 watchlist alerts." |
| End-of-day summary | "EOD: +0.5R today, 4 positions, all stops confirmed." |
| Weekly review | "Weekly review: +2.3R, 3W/1L, 85% adherence." |
| Watchlist update | "AMZN approaching entry zone (2% away)" |
| Data quality info | "momentum-mcp responding slowly (8s latency)" |

**Delivery**: Primary channel only. Respect quiet hours. Can be batched
(multiple routine events combined into one notification).

## Channel Configuration

### Supported channels (via Hermes delivery):

| Channel | Setup | Best for |
|---------|-------|----------|
| CLI / Terminal | Always available | Development, testing |
| Telegram | Bot token + chat ID | Primary mobile delivery |
| Discord | Webhook URL | Team/shared monitoring |
| Email | SMTP configuration | Formal records (weekly/monthly) |

### Channel setup procedure:

#### Telegram (recommended primary):

1. Create a Telegram bot via @BotFather.
2. Get the bot token (keep it secret — treat like a credential).
3. Get your chat ID (send a message to the bot, use the API to find it).
4. Store in Hermes configuration:
   ```
   notifications:telegram:
     enabled: true
     bot_token: <stored securely, NOT in code>
     chat_id: <your chat ID>
     categories: [URGENT, IMPORTANT, ROUTINE]
   ```
5. Test: send a test notification and verify delivery.

#### Discord (optional secondary):

1. Create a webhook in your Discord server settings.
2. Store the webhook URL securely.
3. Configure:
   ```
   notifications:discord:
     enabled: true
     webhook_url: <stored securely>
     categories: [URGENT, IMPORTANT]
   ```

### Channel priority:

For URGENT notifications, deliver to ALL enabled channels simultaneously.
For IMPORTANT/ROUTINE, deliver to the primary channel only (reduces noise).

## Quiet Hours

### Configuration:

```
notifications:quiet_hours:
  enabled: true
  start: "22:00"  # 10 PM local time
  end: "07:00"    # 7 AM local time
  timezone: "America/New_York"
  
  # URGENT notifications ALWAYS bypass quiet hours
  bypass_categories: [URGENT]
  
  # Queue other categories for delivery when quiet hours end
  queue_during_quiet: true
```

### Behavior during quiet hours:

- URGENT: delivered immediately (always).
- IMPORTANT: queued. Delivered at quiet hours end as a batch.
- ROUTINE: queued. Delivered at quiet hours end as a batch.

### Weekend quiet hours:

```
notifications:weekend:
  saturday_quiet: true  # No routine notifications Saturday
  sunday_quiet: true    # No routine notifications Sunday
  weekend_bypass: [URGENT]  # Only URGENT on weekends
  # Saturday morning weekly review still delivers (it's IMPORTANT)
```

## Escalation

### Escalation chain:

If an URGENT notification is not acknowledged within a configured time:

```
notifications:escalation:
  initial_alert: 0 minutes (immediate)
  reminder_1: 5 minutes later (same channel)
  reminder_2: 15 minutes later (all channels)
  final_reminder: 30 minutes later (all channels, marked "UNACKNOWLEDGED")
  max_reminders: 3
```

### Acknowledgment:

The user can acknowledge an alert by:
- Responding to the Telegram/Discord message.
- Taking action in the CLI/terminal.
- The system detects that the user has viewed the alert (if supported).

### What happens if not acknowledged:

After all reminders without acknowledgment:
- Log the unacknowledged alert.
- If the alert is about an unprotected position: the emergency procedure
  should have already submitted a standalone stop.
- The system continues to protect capital automatically where possible.
- The alert remains visible in the next morning briefing.

## Data Masking for External Channels

**Per AGENTS.md rule #7 and the threat model: no real credentials, account
data, or sensitive holdings in external channels.**

### What IS allowed in notifications:

- Symbol names (AAPL, MSFT — these are public)
- Percentage returns (+2.3%, -0.8%)
- R-multiples (+1.5R, -1R)
- Order status (filled, rejected, cancelled)
- Alert types (entry zone, regime change)
- Environment label (PAPER / LIVE)
- Relative values (above/below stop, near target)

### What is NOT allowed in notifications:

- Dollar amounts ($10,000 portfolio, $500 loss)
- Account numbers or IDs
- API keys or credentials
- Number of shares held
- Exact portfolio value
- Buying power amount
- Specific dollar P&L

### Masking example:

```
✅ GOOD: "AAPL entry filled. Stop confirmed. Risk: 0.8% of equity."
❌ BAD:  "Bought 41 shares AAPL at $196.20. Account #PA12345. Equity: $52,340."

✅ GOOD: "Daily P&L: -1.2%. Approaching daily loss limit."  
❌ BAD:  "Lost $627 today. Account balance: $51,713."
```

## Notification Format

### Standard format:

```
[ENVIRONMENT] [CATEGORY] [TIMESTAMP]
[SYMBOL/CONTEXT]: [ONE-LINE SUMMARY]
Action: [WHAT THE USER SHOULD DO]
```

### Example:

```
[PAPER] 🔴 URGENT  10:32 AM ET
AAPL: Stop-loss order NOT confirmed 60s after fill.
Action: Verify protective order immediately.
```

```
[PAPER] 🟡 IMPORTANT  9:45 AM ET
GOOGL: Entered buy zone at $172.50 (buy point: $172.00)
Action: Evaluate for entry if conditions confirm.
```

```
[PAPER] ⚪ ROUTINE  4:15 PM ET
EOD Summary: +0.5R today | 4 positions | All stops confirmed ✅
Action: Review end-of-day report for details.
```

## Notification Testing

### Initial setup test:

After configuring each channel:
1. Send a test URGENT notification.
2. Send a test IMPORTANT notification.
3. Send a test ROUTINE notification.
4. Verify all three are received.
5. Verify data masking is applied correctly.
6. Verify quiet hours would suppress the appropriate categories.

### Periodic delivery test:

Monthly: send a test notification to verify channels are still working.
Broken notification channels can go unnoticed until an emergency.

## Notification State Storage

Store in Hermes memory:

```
notifications:config — channel configuration
notifications:quiet_hours — quiet hours settings
notifications:escalation — escalation chain settings
notifications:history:<date> — today's sent notifications (for dedup)
notifications:unacknowledged — pending urgent alerts
```

## Verification

- At least one notification channel is configured and tested.
- URGENT notifications bypass quiet hours.
- Data masking is applied to all external channel notifications.
- No dollar amounts, account numbers, or credentials in notifications.
- Deduplication prevents alert floods (same event, multiple fires).
- Quiet hours are respected for non-URGENT categories.
- Escalation chain is configured for URGENT alerts.
- Test notifications have been sent and received successfully.
