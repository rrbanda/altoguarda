# Feature Spec: Proposals & Approval — Trade Authorization Pipeline

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F06 (Trade Proposal), AR-F07 (Risk-Policy Gateway), AR-F08 (Human Approval)

---

## 1. Purpose

Proposals are the **authorization gate** between AI-generated trade ideas and broker execution. Every trade must pass through: proposal creation → risk gate evaluation → human approval → execution. No shortcut exists.

---

## 2. Proposal Lifecycle

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart TD
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:3px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef go fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:3px
  Create["Proposal created"]
  Risk{"Risk gate"}
  Block["Blocked, with the reason"]
  Pending["Pending<br/>awaiting approval"]
  Check{"Hash, drift, and expiry"}
  Again["Needs a new approval"]
  Approved["Approved, then execute"]

  Create ==> Risk
  Risk ==>|"fail"| Block
  Risk ==>|"pass"| Pending
  Pending ==>|"you approve"| Check
  Check ==>|"drifted or expired"| Again
  Check ==>|"valid"| Approved
  Again -.-> Pending


  class Create web
  class Risk,Check ask
  class Pending,Again you
  class Approved go
  class Block stop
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
