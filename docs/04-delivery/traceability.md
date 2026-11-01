# Requirement traceability — DRAFT

| PRD requirement | Specification | Contract / design | Required verification |
|---|---|---|---|
| AR-F01/02/03/04/05 | `specs/AR-001-discovery.md` | `market-data-policy.md`, `strategy-spec.md` | Timestamps, deterministic rank, blocked stale evidence |
| AR-F06/07/08/10 | `specs/AR-002-approved-execution.md` | `trade-proposal.md`, `risk-policy.md`, `broker-adapter.md` | Account, mode, approval, duplicate and price drift |
| AR-F09/10/11 | `specs/AR-003-position-lifecycle.md` | `broker-adapter.md`, `events.md` | Partial/rejected/unknown/restart/reconcile |
| AR-F07/11 | `specs/AR-004-risk-controls.md` | `risk-policy.md`, `threat-model.md` | Risk veto, kill switch, stale data, gap handling |
| AR-F12/13/14 | `docs/05-experience/ux-spec.md` | `domain-model.md` | UI approval comprehension, auditable P&L |
| AR-F15/16 | `docs/04-delivery/demo-plan.md` | `performance-and-validation.md` | Reproducible replay, simulated/live segregation |

Missing links must be closed before the relevant issue is marked READY.
