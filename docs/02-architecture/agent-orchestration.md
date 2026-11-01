# Trading-agent orchestration — DRAFT

## Roles in the *runtime product*
- **Market Scout:** identifies candidate instruments from normalized observations and deterministic scanner outputs.
- **Research Analyst:** summarizes verified catalysts, market context and disconfirming evidence.
- **Strategy Evaluator:** runs approved deterministic strategy rules; not LLM opinion-based thresholds.
- **Trade Planner:** assembles typed draft plans from rule outputs and portfolio context.
- **Risk Manager:** deterministic gate, **not** a prompt-only LLM reviewer; can veto any order.
- **Portfolio Monitor:** watches broker-authoritative status, risk and position conditions.
- **Performance Analyst:** computes validated metrics and explains actual vs hypothetical outcome.

## Agent state machine
`OBSERVE -> CANDIDATE -> VALIDATED_SIGNAL -> DRAFT_PROPOSAL -> RISK_CHECKED -> PENDING_APPROVAL -> APPROVED -> PREFLIGHT -> SUBMITTING -> ACKNOWLEDGED/PENDING -> PARTIAL/FILLED/CANCELLED/REJECTED/UNKNOWN -> RECONCILED -> CLOSED/ACTIVE`.
Only deterministic workflow services may transition through approved/submission states. Model output cannot authorize state transitions to live orders.

## Tool use boundaries
Read-only tools for research; separate broker read tools for account state if authorized; broker **write** interface available exclusively inside execution gateway, not as a general-purpose LLM/MCP tool. Assume prompt injection from scraped news, filings and discussion boards.

## Memory
Persistent: requirements, decisions, strategy versions, citations, event/journal records and user-approved preferences. Do not "learn" new strategy rules online without review, versioning and regression evaluation.

## Failure policy
Timeouts, ambiguous state, missing market data or conflicting agent recommendations cause conservative *no new entry* behavior and human-visible diagnostics.
