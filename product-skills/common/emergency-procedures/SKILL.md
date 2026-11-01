---
name: emergency-procedures
description: >
  Capital preservation procedures for crisis situations: kill switch to cancel
  all entries, protective exit review, managed portfolio closure, broker
  disconnect recovery, credential rotation, and circuit-breaker events.
  These procedures override normal workflow. Human always has final authority.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Emergency, Risk, Safety, Kill-Switch, Swing-Trading]
    related_skills: [handle-order-error, reconcile-broker, execute-exit, manage-position]
---

# Emergency Procedures

**Emergency and escalation thresholds (`UNPROTECTED_POSITION_TIMEOUT_SEC`,
`BROKER_DISCONNECT_RETRY_SEC`, `MAX_RECOVERY_ATTEMPTS`, etc.) are in
`references/CONFIG.md`. Read that file for current values.**

**Per AGENTS.md rule #4: "Fail closed when quotes, permissions, execution
state, portfolio data, risk inputs or account identity are uncertain."**

**These procedures are for situations where normal trading workflows are
insufficient and capital is at immediate risk. Speed and correctness
matter more than documentation during an emergency.**

## Emergency Classification

| Level | Situation | Response time |
|-------|-----------|---------------|
| E1 — CRITICAL | Unprotected position, broker security breach, runaway orders | Immediate — seconds |
| E2 — URGENT | Market crash, multiple stops triggered, broker API down | Within 5 minutes |
| E3 — ELEVATED | Regime change to RISK_OFF, unexpected corporate action, news event | Within 30 minutes |
| E4 — CAUTION | Unusual market behavior, system anomaly, performance degradation | Within trading day |

## Procedure 1 — Kill Switch (Cancel All Entries)

**Use when: you need to stop ALL new exposure immediately.**

This cancels all open entry orders (buy orders). It does NOT cancel
protective exit orders (stop-losses, take-profits) on existing positions.

### Steps:
1. Activate the kill switch via the dashboard — this cancels ALL open orders.
   **WARNING**: This also cancels stop-loss and take-profit orders.
2. Immediately call `get_positions` to see all open positions.
3. For EVERY open position, submit a new standalone stop-loss order:
   ```
   {
     "symbol": "<symbol>",
     "side": "sell",
     "type": "stop",
     "stop_price": "<original stop price from trade plan>",
     "qty": "<position quantity>",
     "time_in_force": "gtc"
   }
   ```
4. Verify each stop-loss is accepted.
5. Set a flag: `NEW_ENTRIES_BLOCKED = true`.
6. Log the kill switch activation: timestamp, reason, orders cancelled,
   stops resubmitted.

### Alternative (surgical kill switch):

If you only want to cancel ENTRY orders and preserve bracket stops:
1. Call `get_orders` with `status=open`.
2. Identify entry orders (buy orders that are not bracket child orders).
3. Cancel them individually via `cancel_order_by_id`.
4. Verify bracket child orders (stops, targets) are still active.
5. This is safer but slower than the blanket cancel.

## Procedure 2 — Managed Portfolio Closure

**Use when: liquidating all positions in an orderly manner.**

Situations: catastrophic market event, account closure, strategy failure,
extended vacation, or system decommission.

### Priority order for exits:

1. **Losing positions first**: Exit the biggest losers to stop the bleeding.
2. **Small positions**: Clean up positions that are too small to manage.
3. **Flat positions**: Close positions near breakeven.
4. **Winning positions**: Close winners last (let them run as long as possible
   during the wind-down).

### For each position:

1. Cancel existing bracket orders for the position.
2. Submit a market sell order during regular hours:
   ```
   {
     "symbol": "<symbol>",
     "side": "sell",
     "type": "market",
     "qty": "<full position>",
     "time_in_force": "day"
   }
   ```
3. Confirm the fill.
4. Record the exit in the trade journal.
5. After ALL positions are closed:
   - Run `reconcile-broker` to confirm zero positions.
   - Verify no orphaned orders remain.
   - Log final portfolio value and total P&L.

### Pacing:

- Don't dump everything at once. If the market is already falling,
  hitting market sells on 5 positions simultaneously may worsen your fills.
- Space exits 30-60 seconds apart for illiquid names.
- For liquid names (AAPL, MSFT, etc.), simultaneous is fine.

## Procedure 3 — Unprotected Position Emergency

**Use when: a position exists without a confirmed stop-loss order.**

This is E1 — CRITICAL. A position without a stop can produce unlimited loss.

### Steps:
1. Submit a stop-loss order immediately (see Procedure 1, step 3).
2. If the stop submission fails:
   - Submit a market sell order to exit the position entirely.
   - If that ALSO fails, ALERT HUMAN: "EMERGENCY: Position in [SYMBOL],
     [QTY] shares, no protective order, broker API failing. Log into
     broker web UI and place a manual stop or sell order."
3. Block all new entries until the situation is resolved.
4. After protective order is confirmed, investigate why the original
   stop was missing (bracket failure, cancel race, system bug).

## Procedure 4 — Broker Disconnect Recovery

**Use when: the broker API is unreachable (network outage, maintenance,
rate limiting).**

### Steps:
1. Log the disconnect start time.
2. Assess the situation:
   - Are all positions protected? (If you don't know, assume NO.)
   - Is the market open? (If you don't know, assume YES.)
3. Retry connectivity every 30 seconds for the first 5 minutes.
4. After 5 minutes of sustained outage:
   - ALERT HUMAN with the disconnect details.
   - Advise them to check the broker's status page.
   - If positions are at risk, advise them to use the broker's web dashboard
     to verify or modify orders manually.
5. When connectivity returns:
   - Run `reconcile-broker` BEFORE any other action.
   - Check if any orders filled or were cancelled during the outage.
   - Verify all protective orders are still active.
6. Resume normal operations only after reconciliation is CLEAN.

### Extended outage (>30 minutes during market hours):
- This is now E2 — URGENT.
- The human should monitor positions via the broker's web dashboard (IBKR Client Portal or Schwab.com).
- When the API returns, a full reconciliation is mandatory.

## Procedure 5 — Credential Rotation

**Use when: API keys may have been compromised, or for routine security
rotation.**

### Steps:
1. Block all trading immediately (set `NEW_ENTRIES_BLOCKED = true`).
2. Verify all positions and orders are in known good state via the
   broker web dashboard (not the API, since we're rotating the key).
3. Generate new API key/secret in the broker dashboard.
4. Update the key in the agent's secure credential store (environment
   variable or secrets manager — NEVER in code or config files).
5. Test the new credentials:
   - Call `get_account` — should return account info.
   - Call `get_clock` — should return market status.
6. Revoke the old API key in the broker dashboard.
7. Run `reconcile-broker` with the new credentials.
8. Resume trading if reconciliation is CLEAN.

### NEVER:
- Store old or new credentials in logs, chat messages, or files.
- Use both old and new credentials simultaneously.
- Skip the reconciliation after rotation.

## Procedure 6 — Market Circuit Breaker

**Use when: NYSE market-wide circuit breaker halts trading.**

NYSE circuit breaker levels (as of 2024, based on S&P 500):
- Level 1 (7% decline): 15-minute halt. Trading resumes after.
- Level 2 (13% decline): 15-minute halt. Trading resumes after.
- Level 3 (20% decline): Trading halted for the rest of the day.

### Steps:
1. All orders are paused during the halt — no action is possible.
2. Do NOT attempt to cancel or submit orders during the halt.
3. When trading resumes (Level 1 or 2):
   - Expect extreme volatility and wide spreads.
   - Stop-loss orders may fill at prices far from the stop level.
   - Run `reconcile-broker` immediately.
4. If Level 3 (market closed for the day):
   - Assess overnight risk for all positions.
   - Prepare for a potentially volatile open tomorrow.
   - Consider whether the `manage-position` regime-change exit
     procedure should be activated.
5. After a circuit breaker event:
   - Disable new entries for at least the remainder of the day.
   - Run a full reconciliation.
   - Review all positions for changed risk profiles.

## Procedure 7 — System Error Recovery

**Use when: the agent itself crashes, restarts, or enters an inconsistent state.**

### Steps:
1. On startup after crash: run `reconcile-broker` (STARTUP trigger).
2. Determine last known good state:
   - Last reconciliation timestamp from Hermes memory.
   - Last order submission from local logs.
3. Check for any orders that may have been submitted but not confirmed:
   - Query by client_order_id for any in-flight orders.
4. Verify all protective orders for open positions.
5. Resume normal operations only after reconciliation is CLEAN.
6. Review the crash cause and add to incident log.

## Emergency Communication Template

When alerting the human during an emergency:

```
🚨 EMERGENCY: [E1/E2/E3/E4] — [Brief description]

SITUATION:
- What happened: [one sentence]
- Affected: [symbol(s), position size(s)]
- Current price: [price] | Stop: [stop price]
- Risk exposure: [dollar amount at risk]

ACTION NEEDED:
- [Specific action the human should take]
- [Where to do it: broker web UI, API, etc.]

WHAT THE AGENT HAS DONE:
- [Steps already taken]
- [Current state of protective orders]

TIME SENSITIVITY:
- [How urgent — immediate, within X minutes, by end of day]
```

Do NOT include account numbers, API keys, or exact portfolio values
in notifications sent through external channels (Telegram, etc.).

## Verification

- Kill switch cancels entries while preserving (or re-establishing) stops.
- Every open position has a confirmed stop-loss after any emergency procedure.
- Credential rotation completes without trading gap (protective orders remain).
- Reconciliation runs after EVERY emergency procedure.
- Human is notified with actionable information (not raw error dumps).
- New entries are blocked during and after emergency until situation is resolved.
- No sensitive data (credentials, account numbers) in emergency notifications.
