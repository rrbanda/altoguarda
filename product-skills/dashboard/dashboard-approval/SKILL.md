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

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Approval queue · pending count"]
  P1["Pending approval"]
  P2["Pending approval"]
  Recent["Recent decisions, last 24 hours"]
  Head --> P1
  Head --> P2
  Head --> Recent
  class Head,Recent you
  class P1,P2 ask

```

## Approval Detail View

When "Review & Approve" is clicked, show FULL detail:

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Trade approval · expiry clock"]
  Params["Order parameters"]
  Risk["Risk assessment"]
  Why["Trade rationale"]
  Hash["Approval hash"]
  Px["Live price check"]
  Act["Approve or reject"]
  Head ==> Params ==> Risk ==> Why ==> Hash ==> Px ==> Act
  class Head,Px ask
  class Params,Why you
  class Risk stop
  class Hash db
  class Act go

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
