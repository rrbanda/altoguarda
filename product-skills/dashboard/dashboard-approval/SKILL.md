---
name: dashboard-approval
description: >
  Trade approval interface with cryptographic hash verification, risk
  summary, order preview, and expiring approval flow. Implements the
  human-in-the-loop gate for LIVE mode and optional PAPER supervision.
  The most safety-critical UI surface in Altoguarda — every pixel must
  faithfully represent the order that will be submitted.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Approval, Safety, Trading, Human-In-The-Loop, Swing-Trading]
    related_skills: [approve-trade, draft-trade-plan, portfolio-risk-gate, execute-entry, execute-exit]
---

# Dashboard — Trade Approval

**AGENTS.md rule #2: "An LLM may propose or explain plans but must not hold
live broker order credentials." This UI is the deterministic approval
gateway. It MUST render every order parameter exactly as the broker will
receive. Any mismatch between what the user sees and what the broker
receives is a critical security defect.**

## Approval Queue

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Approval Queue                   2 pending        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── PENDING APPROVAL ──────────────────────────────────┐   │
│  │  AAPL  BUY  85 shares @ Market                       │   │
│  │  Risk: $525.70 (0.75%)    R:R 2.1:1                  │   │
│  │  Stop: $190.00  Target: $208.40                       │   │
│  │  ⏱ Expires in 27:42                                   │   │
│  │  [Review & Approve]  [Reject]                         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── PENDING APPROVAL ──────────────────────────────────┐   │
│  │  MSFT  SELL  EXIT 50 shares (time stop)               │   │
│  │  Reason: 15-day hold limit reached                    │   │
│  │  ⏱ Expires in 14:08                                   │   │
│  │  [Review & Approve]  [Reject]                         │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── RECENT DECISIONS (last 24h) ───────────────────────┐   │
│  │  ✅ NVDA BUY 120 — Approved 09:43 ET                 │   │
│  │  ❌ TSLA BUY 40  — Rejected 09:38 ET (too volatile)  │   │
│  │  ⏱ META SELL 60  — Expired (not reviewed in time)     │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Approval Detail View

When "Review & Approve" is clicked, show FULL detail:

```
┌─────────────────────────────────────────────────────────────┐
│  TRADE APPROVAL — REVIEW CAREFULLY                          │
│  ⏱ Expires: 2026-10-31 10:12 ET (27:42 remaining)         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── ORDER PARAMETERS ──────────────────────────────────┐   │
│  │ Symbol:         AAPL (Apple Inc)                      │   │
│  │ Action:         BUY (new entry)                       │   │
│  │ Quantity:       85 shares                             │   │
│  │ Order type:     Market                                │   │
│  │ Time in force:  Day                                   │   │
│  │ Account:        PAPER-xxxx (paper trading)            │   │
│  │ Mode:           PAPER                                 │   │
│  │                                                       │   │
│  │ Bracket orders:                                       │   │
│  │  Stop-loss:     SELL 85 AAPL @ STOP $190.00           │   │
│  │  Take-profit:   SELL 85 AAPL @ LIMIT $208.40          │   │
│  │                                                       │   │
│  │ client_order_id: ar-2026-10-31-aapl-buy-abc123        │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── RISK ASSESSMENT ───────────────────────────────────┐   │
│  │ Risk amount:    $525.70 (0.75% of $70,093)            │   │
│  │ Stop distance:  3.16% from current price              │   │
│  │ R:R ratio:      2.08:1                                │   │
│  │ Portfolio heat:  1.8% → 2.55% (of 3.0% max)          │   │
│  │ Position count:  3 → 4 (of 6 max)                    │   │
│  │ Sector:         Technology (2 of 2 max already)       │   │
│  │                                 ⚠️ At sector limit   │   │
│  │                                                       │   │
│  │ Risk gate:      ALLOW (decision_id: rg-xyz789)        │   │
│  │ Gate timestamp: 2026-10-31 09:42:18 ET                │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── TRADE RATIONALE ───────────────────────────────────┐   │
│  │ Setup: VCP contraction (4 contractions, 3.2% tight)   │   │
│  │ Catalyst: Earnings beat + guidance raise 10/28        │   │
│  │ SEPA: 8/8 criteria met                                │   │
│  │ Regime: RISK_ON (breadth 64% > 60% threshold)         │   │
│  │ RS rank: 84 (> 70 minimum)                            │   │
│  │                                                       │   │
│  │ Proposal created: 2026-10-31 09:40:12 ET              │   │
│  │ Proposal ID: prop-2026-10-31-aapl-buy-abc123          │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── APPROVAL HASH ─────────────────────────────────────┐   │
│  │ SHA-256 of order parameters:                          │   │
│  │ 7f3a2b1c...d4e5f6a7 (click to reveal full hash)      │   │
│  │                                                       │   │
│  │ This hash binds your approval to the EXACT order      │   │
│  │ parameters shown above. If any parameter changes      │   │
│  │ after approval, the hash will not match and the       │   │
│  │ order will be rejected.                               │   │
│  │                                                       │   │
│  │ Hash covers: symbol, side, qty, type, TIF, stop,      │   │
│  │ take-profit, account, mode, client_order_id,          │   │
│  │ risk_amount, risk_pct, gate_decision_id,              │   │
│  │ proposal_id, and 8 more fields (22 total)             │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌── LIVE PRICE CHECK ──────────────────────────────────┐   │
│  │ Current AAPL: $196.35 (as of 09:44:12 ET)            │   │
│  │ Proposal used: $196.20                                │   │
│  │ Drift: +0.08% (within 1.5% DRIFT_THRESHOLD)  ✅      │   │
│  │                                                       │   │
│  │ ⚠️ If price drifts > 1.5% before submission, the     │   │
│  │ order will be automatically invalidated.              │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  [Approve & Submit]    [Reject with Reason]            │ │
│  │                                                        │ │
│  │  By approving, you authorize the execution gateway     │ │
│  │  to submit this exact order to the broker.             │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

## Approval Actions

### Approve
1. User clicks "Approve & Submit"
2. For LIVE mode: require Ed25519 signature (CLI-based)
3. System verifies hash matches current order parameters
4. System verifies approval not expired (`APPROVAL_EXPIRY_MINUTES`)
5. System verifies price drift within `DRIFT_THRESHOLD_PCT`
6. If all pass: submit to broker via deterministic gateway
7. Show confirmation: "Order submitted" with broker confirmation ID
8. If any fail: show specific failure reason, do NOT submit

### Reject
1. User clicks "Reject with Reason"
2. Require rejection reason (predefined options + free text):
   - "Market conditions changed"
   - "Risk too high"
   - "Better entry available"
   - "Earnings too close"
   - "Not following rules"
   - Other (free text)
3. Log rejection with reason to audit trail
4. Move to Recent Decisions

### Expiry
- Countdown timer always visible
- Warning at 5 minutes remaining (amber flash)
- When expired: auto-reject with reason "Approval window expired"
- Log to audit trail
- Agent may re-propose if conditions still valid

## Exit Approvals

Exit approvals show additional context:
- Current position P&L
- Why exit is proposed (time stop, earnings approaching, thesis broken)
- Which protective orders will be cancelled
- Tax implications (short-term vs long-term gain/loss)
- Alternative: "Keep position and trail stop instead?"

## PAPER Mode Behavior

- In PAPER mode with `PAPER_AUTO_APPROVE = true`:
  auto-approved proposals show in Recent Decisions with "Auto" badge
- In PAPER mode with supervision: same approval flow as LIVE
  but without Ed25519 signature requirement
- Always show PAPER badge prominently on approval form

## LIVE Mode Additional Safeguards

- Ed25519 signature required (CLI tool, not browser-based)
- Double confirmation: "You are trading LIVE with real money"
- Account identifier verification (show last 4 of account ID)
- Cannot approve from a session that hasn't been authenticated
  within `LIVE_SESSION_MAX_AGE_MINUTES`

## Notification Integration

When a proposal arrives:
1. Push notification to configured channels
2. Include: symbol, action, quantity, risk amount, urgency
3. Deep link to approval detail view
4. If not reviewed within half the expiry window: escalation notification

## Verification

- Approval hash matches SHA-256 of all 22 fields listed in approve-trade
- Expired approvals cannot be approved (server-side enforcement)
- Drift check uses real-time price at approval time, not proposal time
- LIVE mode requires Ed25519 signature from authorized key
- Rejected proposals log reason to audit trail
- Order parameters shown match exactly what broker will receive
- Account/mode displayed matches the actual submission target
- Auto-approve only works in PAPER mode, never LIVE
