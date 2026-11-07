# Feature Spec: Proposals & Approval — Trade Authorization Pipeline

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F06 (Trade Proposal), AR-F07 (Risk-Policy Gateway), AR-F08 (Human Approval)

---

## 1. Purpose

Proposals are the **authorization gate** between AI-generated trade ideas and broker execution. Every trade must pass through: proposal creation → risk gate evaluation → human approval → execution. No shortcut exists.

---

## 2. Proposal Lifecycle

```
Agent creates proposal (POST /api/proposals)
    │
    ▼
┌──────────────────────────────────┐
│  12-CHECK RISK GATE (automatic)  │
│  Heat, drawdown, concentration,  │
│  daily loss, position count,     │
│  stop verification, mode check   │
└──────────────┬───────────────────┘
               │
    ┌──────────┴──────────┐
    │                     │
  PASS                  FAIL
    │               (blocked with
    ▼                explanation)
┌──────────────┐
│   PENDING    │ ← TTL: 30 min
│  (awaiting   │
│   approval)  │
└──────┬───────┘
       │ User clicks Approve
       ▼
┌──────────────────────────────────┐
│  SHA-256 HASH VERIFICATION       │
│  + Entry price drift check (2%)  │
│  + Approval TTL: 5 min           │
└──────────────┬───────────────────┘
               │
    ┌──────────┴──────────┐
    │                     │
  VALID               DRIFTED
    │              (re-approval
    ▼               required)
┌──────────────┐
│  APPROVED    │
│  → Execute   │
└──────────────┘
```

**States:** `PENDING` → `APPROVED` / `REJECTED` / `EXPIRED`

---

## 3. Risk Gate (12 Checks)

The risk engine runs 12 deterministic checks before any proposal can be approved:

| # | Check | Block Condition |
|---|-------|-----------------|
| 1 | Trading mode | Mode is DISABLED |
| 2 | Trading gate | Gate is CLOSED (post-reconciliation failure) |
| 3 | Market hours | Market is closed (soft warning, not hard block) |
| 4 | Portfolio heat | Adding this trade exceeds 3.0% heat limit |
| 5 | Position count | Would exceed max positions (5-6) |
| 6 | Daily loss limit | Daily P&L already at -2% |
| 7 | Drawdown pause | Drawdown from peak > 6% |
| 8 | Drawdown hard stop | Drawdown > 10% |
| 9 | Concentration | Single position > max concentration % |
| 10 | Stop-loss present | Proposal missing stop price |
| 11 | Reward-to-risk | R:R below minimum threshold |
| 12 | Duplicate check | Already have an open position in this symbol |

Each check returns PASS/FAIL with explanation. Any FAIL blocks the proposal.

---

## 4. API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/proposals` | GET | List proposals (filterable by status) |
| `/api/proposals` | POST | Create proposal (agent or manual) |
| `/api/proposals/[id]` | GET | Get single proposal with risk gate results |
| `/api/proposals/[id]` | DELETE | Delete a proposal |
| `/api/proposals/[id]/approve` | POST | Approve with hash verification |
| `/api/proposals/[id]/reject` | POST | Reject with reason |
| `/api/risk` | GET | Current risk summary + circuit breaker states |

---

## 5. UI Components

**Proposals Page** (`/proposals`): Status-tabbed list (Pending / Approved / Rejected / Expired) with one-click approve/reject, risk gate result display, and delete confirmation.

**Risk Page** (`/risk`): Circuit breaker gauges with gradient progress bars for heat, daily loss, drawdown, and position count.

---

## 6. Safety Constraints

- SHA-256 hash binds approval to exact payload — any modification invalidates
- Entry price drift > 2% from proposal price requires re-approval
- Proposals expire after 30 minutes; approvals expire after 5 minutes
- Risk gate is purely deterministic — no LLM involvement
- Trading gate (PostgreSQL decision row) starts closed and blocks new orders until reconciliation is clean. Redis is not the authority.

---

## 7. Implementation Status

| Component | Status |
|-----------|--------|
| Proposal CRUD + risk gate | ✅ Built |
| SHA-256 approval binding | ✅ Built |
| Drift detection | ✅ Built |
| 12-check risk engine | ✅ Built |
| Circuit breaker UI | ✅ Built |
| Proposal expiry (background job) | ✅ Built |
| Proposals page with tabs | ✅ Built |
