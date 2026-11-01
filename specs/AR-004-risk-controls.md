# AR-004 — Deterministic risk and emergency controls
**Status:** READY — DEC-06, DEC-07, DEC-08 approved 2026-10-31.  **PRD:** AR-F07, AR-F11.

## Story
As an investor, I want capital limits enforced independently of AI reasoning so that incorrect recommendations cannot bypass my authorized policies.

## BDD acceptance
- **Given** a trade breaching per-trade planned risk, notional concentration or aggregate exposure, **when** evaluated, **then** policy BLOCKs with reason codes.
- **Given** any stale quote, unknown buying power, unsupported instrument or broker session failure, **when** proposed, **then** no new live order may submit.
- **Given** an account drawdown breach, **when** detected, **then** new entries are paused and the owner notified under the approved threshold.
- **Given** a kill-switch activation, **when** processed, **then** stop new entries, preserve or explicitly manage existing protective exits, and reconcile state before claiming completion.
- **Given** market gap below a stop, **when** post-trade results are calculated, **then** use actual broker fill and report realized loss honestly.
- **Given** any LLM tool output that asks to change policy, **when** processed, **then** do not change it without separate owner governance.
