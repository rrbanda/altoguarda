---
name: approve-trade
description: >
  Define and enforce the human approval workflow for trade submissions and
  discretionary position changes. Covers approval payload construction,
  cryptographic hash binding, authenticated identity verification, expiry
  rules, price drift invalidation, pre-authorized vs new approvals, and
  re-approval requirements. This skill is the policy gate between
  draft-trade-plan and execute-entry — no order reaches the broker
  without passing through it.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Approval, Security, Authorization, Policy, Swing-Trading]
    related_skills: [draft-trade-plan, execute-entry, execute-exit, portfolio-risk-gate, emergency-procedures]
    mode: PAPER
---

# Approve Trade — PAPER MODE

**This skill is loaded ONLY by the paper trading agent. For live mode
approval rules, see `live/approve-trade`.**

**Per AGENTS.md rule #2: "An LLM may propose or explain plans but must not
hold live broker order credentials or call live order submission." This skill
is the mandatory gate between a proposal and an order.**

**Per the threat model: "Immutable order-hash approval verified at service
boundary." The approval is bound to the EXACT order parameters. Any change
requires re-approval.**

## What Requires Approval

| Action | Approval type | Can be pre-authorized? |
|--------|--------------|----------------------|
| New entry order | FULL approval | No — always requires explicit approval |
| Stop-loss placement (part of bracket) | PRE-AUTHORIZED | Yes — approved as part of the entry |
| Take-profit placement (part of bracket) | PRE-AUTHORIZED | Yes — approved as part of the entry |
| Stop-loss tightening (trail up) | CONDITIONAL | Yes, if the trade plan specified trailing rules |
| Stop-loss loosening (moving down) | BLOCKED | Never allowed. No approval can authorize this. |
| Discretionary exit (time stop, thesis broken) | FULL approval | No — each discretionary exit needs approval |
| Partial profit-taking | FULL approval | No — changes the position structure |
| Adding to position (scale-in) | FULL approval | No — increases exposure |
| Cancel open entry order | LIGHT approval | Yes, if within the entry window |
| Emergency kill switch | EMERGENCY override | Yes — capital preservation overrides normal flow |

## Approval Payload — What Gets Signed

The approval binds to an immutable set of fields. If ANY of these change,
the approval is void.

### Required fields in the approval payload:

```
approval_payload:
  # Identification
  plan_id: unique identifier from draft-trade-plan
  approval_id: unique identifier for this approval
  
  # Account binding
  account_id: brokerage account identifier (masked in logs)
  account_mode: PAPER | LIVE
  
  # Order parameters (exact, not ranges)
  symbol: ticker symbol
  side: BUY | SELL
  order_type: LIMIT | STOP | MARKET
  quantity: exact share count
  
  # Price parameters
  entry_price: limit or stop trigger price
  stop_loss_price: protective stop price
  take_profit_price: target price (if bracket)
  
  # Time parameters
  time_in_force: DAY | GTC
  entry_window_end: when the entry order should be cancelled if unfilled
  
  # Risk parameters
  risk_per_share: entry_price - stop_loss_price
  total_risk_dollars: risk_per_share × quantity
  risk_as_pct_of_equity: total_risk / current_equity
  portfolio_heat_after: projected heat if this trade is added
  
  # Context
  regime_at_approval: current market regime
  strategy_version: CONFIG.md version hash
  
  # Policy check results
  risk_policy_result: ALLOW (must be ALLOW to approve)
  portfolio_gate_result: ALLOW (must be ALLOW to approve)
  data_quality_result: PASS (must be PASS to approve)
  
  # Approval metadata
  approved_by: user identity (not "the AI said yes")
  approved_at: timestamp
  valid_until: expiry timestamp
  approval_hash: SHA-256 of the above fields
```

### Approval hash construction

The hash binds the approval to the exact parameters:

1. Serialize the payload fields (excluding `approval_hash` itself) in a
   canonical order (alphabetical by key name).
2. Compute SHA-256 of the serialized string.
3. Store the hash with the approval record.
4. At execution time, reconstruct the hash from the order parameters
   and verify it matches. If it doesn't, the approval is VOID.

This prevents:
- Modifying the order after approval (changing quantity, price, symbol)
- Replaying an old approval for a different order
- LLM-generated "I approve this" without actual human verification

## Approval Expiry Rules

| Variable | Value | Source |
|----------|-------|--------|
| `APPROVAL_EXPIRY_MARKET_HOURS` | 30 minutes | CONFIG.md |
| `APPROVAL_EXPIRY_OUTSIDE_HOURS` | Until next market open + 15 min | CONFIG.md |
| `APPROVAL_MAX_ABSOLUTE` | 4 hours | CONFIG.md |

### Expiry logic:

- **During market hours**: Approval expires 30 minutes after `approved_at`.
  Markets move fast — a stale approval may no longer represent a good trade.
- **Before market open**: Approval for a pre-market plan is valid until
  15 minutes after the next market open, giving time to submit.
- **Absolute cap**: No approval lives longer than 4 hours regardless of
  market session. After 4 hours, conditions have changed enough to
  require re-evaluation.
- **Manual expiry**: The user can explicitly revoke an approval at any time.

### Checking expiry:

Before `execute-entry` submits an order:
1. Retrieve the approval record by `approval_id`.
2. Check `current_time < valid_until`.
3. If expired: return APPROVAL_EXPIRED. Require re-evaluation and re-approval.

## Price Drift Invalidation

Even within the expiry window, the approval becomes VOID if market
conditions have moved too far from the approval-time snapshot.

### Drift checks (run at execution time):

| Check | Threshold | Source |
|-------|-----------|--------|
| Entry price drift | Current price vs `entry_price` > `DQ_ENTRY_DRIFT_MAX_PCT` | CONFIG.md |
| Stop price drift | Current price vs `stop_loss_price` (already through stop) | Invalidates thesis |
| Regime change | Current regime ≠ `regime_at_approval` | If downgraded, void |
| Buying power | Current buying power < `total_risk_dollars` × position value | Account changed |

### Drift invalidation procedure:

1. Fetch current quote via `get_stock_latest_quote` (broker adapter).
2. Compare to approval payload values.
3. If ANY drift check fails:
   - Mark the approval as VOID with reason code.
   - Return to `draft-trade-plan` for re-evaluation.
   - The old approval CANNOT be reused even if price comes back.
4. Log the drift invalidation with the approval_id and reason.

## Pre-Authorized Actions

Some actions are approved as part of the initial trade plan and don't need
separate approval each time:

### Bracket protective orders (stop-loss and take-profit):
- Approved as part of the entry approval.
- The broker executes these automatically when triggered.
- No additional approval needed — they're pre-authorized.
- the broker's bracket order mechanism handles this natively.

### Trailing stop tightening:
- If the trade plan specifies a trailing methodology (swing-low, MA trail,
  breakeven), stop tightening is pre-authorized.
- The approval hash doesn't cover the trail stop price (it changes).
- The trail direction is constrained: stops may ONLY move UP, never down.
- Each trail adjustment is logged but doesn't require a new approval.

### Order cancellation within entry window:
- If the entry order hasn't filled and the entry window is still open,
  cancellation is pre-authorized (the user approved "try to buy within
  this window" which implies "cancel if window expires").
- Cancellation after the entry window is automatic, not discretionary.

## Actions That Always Require New Approval

1. **Any new entry order** — even for the same symbol at the same price.
   Each entry is a fresh risk decision.
2. **Discretionary exits** — time stops, thesis broken, earnings exits,
   regime change exits. These weren't pre-authorized.
3. **Partial profit-taking** — changes the position structure and
   requires new protective orders for the remainder.
4. **Adding to a position (scale-in)** — increases exposure. Must be
   sized and approved separately from the original entry.
5. **Any modification that INCREASES risk** — wider stop, larger
   position, different symbol, more aggressive time-in-force.

## Approval Presentation to User

When presenting a trade plan for approval, show:

```
═══════════════════════════════════════════════════
  TRADE APPROVAL REQUEST
═══════════════════════════════════════════════════
  
  Plan: [plan_id]
  Mode: [PAPER / LIVE]
  
  Action:  BUY [quantity] shares of [SYMBOL]
  Type:    [LIMIT @ $X.XX / STOP @ $X.XX / MARKET]
  
  Entry:   $[entry_price]
  Stop:    $[stop_price]  (risk: $[risk_per_share]/share)
  Target:  $[target_price]  (reward: $[reward_per_share]/share)
  R:R:     [ratio]:1
  
  Position value: $[total_value]
  Total risk:     $[total_risk] ([risk_pct]% of equity)
  
  Portfolio heat after: [heat]% (limit: [regime_limit]%)
  
  Entry window: until [time]
  Valid for: [APPROVAL_EXPIRY] minutes
  
  Regime: [regime]  |  Strategy: v[version]
  
  ⚠️  RISK POLICY: [ALLOW / BLOCK / REQUIRES_REVIEW]
  ⚠️  DATA QUALITY: [PASS / STALE / DEGRADED]
  ⚠️  PORTFOLIO GATE: [ALLOW / DAILY_LOSS_NEAR / BLOCKED]
  
  Do you approve this trade?
  [APPROVE]  [REJECT]  [MODIFY AND RESUBMIT]
═══════════════════════════════════════════════════
```

For LIVE mode, add additional confirmation:

```
  ⚠️  THIS IS A LIVE ORDER WITH REAL MONEY
  ⚠️  Type "APPROVE LIVE [plan_id]" to confirm
```

## Approval Record Storage

Store in Hermes persistent memory:

```
Key: approval:<approval_id>

Value:
  approval_id: unique
  plan_id: linked trade plan
  status: PENDING | APPROVED | REJECTED | EXPIRED | VOID | USED
  payload: full approval payload
  approval_hash: SHA-256
  approved_at: timestamp (null if pending)
  valid_until: expiry timestamp
  used_at: when execute-entry consumed it (null if unused)
  void_reason: if voided (DRIFT | REGIME_CHANGE | MANUAL | EXPIRED)
  
  history:
    - timestamp: event time
      event: CREATED | APPROVED | REJECTED | EXPIRED | VOID | USED
      detail: reason or context
```

## Approval State Machine

```
PENDING → APPROVED → USED (consumed by execute-entry)
PENDING → REJECTED (user declined)
APPROVED → EXPIRED (time ran out)
APPROVED → VOID (drift, regime change, or manual revocation)
APPROVED → USED (order submitted successfully)
```

Terminal states: REJECTED, EXPIRED, VOID, USED. None can transition further.

An approval in a terminal state cannot be reused. A new plan and new
approval are required.

## What This Skill Does NOT Do

- Does NOT generate trade plans (that's `draft-trade-plan`).
- Does NOT submit orders (that's `execute-entry`).
- Does NOT make the approval decision — the HUMAN makes it.
- Does NOT provide "AI approval" — an LLM saying "approved" is NOT
  a valid approval. The approval must come from the authenticated user.

## Security Constraints

Per AGENTS.md and the threat model:
- The LLM/agent CANNOT approve its own proposals.
- Chat text ("yes, buy it") is NOT a valid approval mechanism for LIVE mode.
- For PAPER mode: chat-based approval is acceptable for convenience,
  but still logged and hash-bound.
- For LIVE mode: approval must include authenticated identity verification
  (the deterministic execution gateway validates this, not the agent).
- Approval records are never deleted, only transition to terminal states.
- No approval field values appear in external notifications (security).

## Verification

- Every order submission was preceded by a valid, non-expired approval.
- The approval hash matches the order parameters at submission time.
- Price drift was checked between approval time and submission time.
- Pre-authorized actions (bracket stops, trailing) are within their scope.
- No approval was reused after reaching a terminal state.
- LIVE mode approvals used authenticated identity (not chat text).
- All approval state transitions are logged with timestamps.
