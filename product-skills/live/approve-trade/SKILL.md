---
name: approve-trade-live
description: >
  LIVE MODE approval workflow — stricter than paper. Requires authenticated
  identity verification via the deterministic execution gateway. Chat text
  or UI clicks alone are NOT sufficient for live order approval. Uses the
  same SHA-256 hash binding as paper, plus Ed25519 signature verification.
  No auto-approval is ever permitted in live mode.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [Trading, Approval, Security, Authorization, Live, Swing-Trading]
    related_skills: [draft-trade-plan, execute-entry, execute-exit, portfolio-risk-gate, emergency-procedures]
    mode: LIVE
---

# Approve Trade — LIVE MODE

**This skill is loaded ONLY by the live trading agent. For paper mode
approval rules, see `paper/approve-trade`.**

**Per AGENTS.md rule #2: "An LLM may propose or explain plans but must not
hold live broker order credentials or call live order submission."**

**Per AGENTS.md rule #3: "LIVE mode is privileged. No mode switch based
solely on chat text, UI selector or model output."**

## Critical Differences from Paper Mode

| Aspect | Paper Mode | Live Mode |
|--------|-----------|-----------|
| Approval method | Chat-based or AUTO (bot mode) | Authenticated identity + Ed25519 signature |
| Auto-approval | Allowed (risk gates still enforced) | **NEVER** — every order requires human |
| "Yes, buy it" in chat | Accepted as approval | **NOT** a valid approval |
| Expiry | 30 min market hours | 30 min market hours (same) |
| Hash binding | SHA-256 (same) | SHA-256 + Ed25519 signature |
| Drift check | 2% (same) | 2% (same) |

## Approval Flow

1. Agent presents the trade proposal (same format as paper).
2. User reviews in the dashboard approval UI.
3. User clicks APPROVE — dashboard sends the approval to the
   **deterministic execution gateway** (not the agent).
4. Gateway verifies:
   - Authenticated session (not expired)
   - Approval hash matches order parameters
   - Ed25519 signature is valid
   - Risk gates passed (re-checked at gateway)
   - Drift within tolerance
5. Gateway submits to the live broker.
6. Agent is notified of the result (fill/rejection).

**The agent NEVER holds live broker credentials. The gateway does.**

## What Requires Approval (same as paper, but NO pre-authorization for exits)

| Action | Approval type |
|--------|--------------|
| New entry order | FULL approval with Ed25519 |
| Discretionary exit | FULL approval with Ed25519 |
| Partial profit-taking | FULL approval with Ed25519 |
| Adding to position | FULL approval with Ed25519 |
| Stop-loss tightening (trail up) | PRE-AUTHORIZED (from entry approval) |
| Stop-loss loosening | **BLOCKED** — never allowed |
| Kill switch | EMERGENCY override (no Ed25519 needed) |

## Additional Live Confirmation

When presenting a live trade for approval:

```
  ⚠️  THIS IS A LIVE ORDER WITH REAL MONEY
  ⚠️  Type "APPROVE LIVE [plan_id]" or sign via dashboard
  ⚠️  Approval expires in [APPROVAL_EXPIRY] minutes
```

## Verification (stricter than paper)

- Every live order was approved via authenticated identity (not chat text).
- Ed25519 signature verified at the execution gateway boundary.
- No auto-approval was used for any live order.
- Approval hash matched at gateway submission time.
- All approval records are retained for audit trail.
- The agent did NOT submit the order directly — the gateway did.
