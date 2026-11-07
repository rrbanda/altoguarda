# System architecture — DRAFT, proposed reference design

> **As built:** read [the desk](as-built-desk.md), [the agent](as-built-agent.md), and [the backend](as-built-backend.md). Those pages describe the code. The sections below are the original proposal. Where they disagree, the as-built pages win. This file is not authorization to add a second execution service or to leave the broker and framework undecided.

## Principle
AI reasons about evidence and recommends actions; **deterministic policy + execution components** own risk, approvals and broker side effects.

## Bounded contexts
1. Market data ingestion and evidence normalization (typed, timestamped, quality flags).
2. Strategy evaluation and signal lifecycle (deterministic indicators and rules).
3. Research/reasoning agent (catalysts, explanation, ranked proposals; untrusted-source isolation).
4. Portfolio + accounting (broker-reconciled holdings, cash, P&L, capital).
5. Risk policy engine (pure deterministic decisions and policy versioning).
6. Approval service (authenticated approval of immutable order payload; no natural-language shortcut).
7. Execution gateway and broker adapter (least privilege, idempotency, lifecycle reconciliation).
8. Event log and audit store (versioned events, state change evidence, retention).
9. Notifications and dashboard (clear PAPER/LIVE mode, traceability).
10. Offline evaluation and replay (historical data without any live side effects).

## Trust boundaries
- Research agent: read-only market/research access; writes **proposals only**, cannot hold live trading secrets.
- Risk/approval: typed data and deterministic authorization, independent of LLM prompts.
- Execution gateway: separately deployed/secured service; allowlisted approved broker calls only.
- Data sources and MCP tool output: untrusted and validated.
- Browser/UI: no broker keys, no authority to switch server mode via front-end flag.

## Core runtime path
`Market source -> normalization -> strategy rules -> research agent -> typed proposal -> risk engine -> approval -> preflight -> execution gateway -> broker -> reconciliation -> portfolio/audit/notifications`.

## Engineering choices TBD
Language/framework, agent runtime (LangGraph optional), deployment, persistence/event bus, broker, market data provider, frontend, auth, metrics stack. Capture material selections in ADRs with tradeoffs and exit criteria.

## Recovery
After restart, derive all active order states from broker reconciliation plus durable local events. Never replay an order submission merely because a queue message was redelivered.
