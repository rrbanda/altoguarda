# Documentation Index

> All documentation is DRAFT unless an approval record explicitly states otherwise.
> Document text is not authorization to place orders.

## Product manual (as built)

The operator document is [the product manual](manual/README.md). The root [README](../README.md) is the front door. Architecture of the running system is [the desk](02-architecture/as-built-desk.md), [the agent](02-architecture/as-built-agent.md), and [the backend](02-architecture/as-built-backend.md).

Use this index for requirements, accepted ADRs, and delivery notes. When a draft below disagrees with the manual, the manual describes the code and the draft remains the requirement or the historical design.

Drafts that are not a description of the current build:

| Document | Why it is not the build |
|----------|-------------------------|
| [System architecture](02-architecture/system-architecture.md) | Proposes an undecided stack and a separate execution gateway. The Next.js server is that path. |
| [Implementation architecture](02-architecture/implementation-architecture.md) | Still specifies Redis pub/sub. The build does not. |
| [UI implementation plan](04-delivery/ui-implementation-plan.md) | A build estimate. The screens that exist are in the manual. |
| [Paper-mode gap analysis](04-delivery/paper-mode-gap-analysis.md) | A dated snapshot, not the source of truth. |

---

## Product (`00-product/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [PRD](00-product/prd.md) | DRAFT | 16 capabilities, non-functional requirements, V1 definition of done |
| [Open decisions](00-product/open-decisions.md) | **15/15 APPROVED** | Decision register with evidence, alternatives, and impact |
| [Product charter](00-product/product-charter.md) | DRAFT | Vision, guiding principles, north-star metrics |
| [Personas](00-product/personas.md) | DRAFT | Target user and jobs-to-be-done |
| [UK market expansion](00-product/uk-market-expansion.md) | DRAFT | LSE/UK gap analysis for future expansion |

### Feature specs (`00-product/feature-*.md`)

| Document | Status | Purpose |
|----------|--------|---------|
| [**Discover**](00-product/feature-discovery.md) | **IMPLEMENTED** | Purpose, how to use, pipeline, APIs (AR-F02) — start here for Discover |
| [Discover Tell · Show · Tell](00-product/feature-discovery-tell-show-tell.md) | **IMPLEMENTED** | Demo/onboarding script for Discover (layman walkthrough) |
| [**Analysis**](00-product/feature-analysis.md) | **DEFINED** | Purpose, ownership, paper acceptance, OD-AN decisions (AR-F03/F05) |
| [Analysis Tell · Show · Tell](00-product/feature-analysis-tell-show-tell.md) | **DEFINED** | Demo/onboarding script for Analysis |
| [Analysis ← TradingAgents research](00-product/feature-analysis-tradingagents-research.md) | **RESEARCH** | Temp-clone study: reusable patterns vs hard no-gos |
| [Analysis UI/UX + journeys](00-product/feature-analysis-ux-journey.md) | **TARGET VISION** | Rich UI north star + J1–J5 (prototype is not the bar) |
| [Proposals](00-product/feature-proposals.md) | DRAFT | Trade proposals |
| [Execution](00-product/feature-execution.md) | DRAFT | Approved execution path |
| [Alerts](00-product/feature-alerts.md) | DRAFT | Watchlist alerts (not Discover Qualified) |
| [Performance](00-product/feature-performance.md) | DRAFT | Performance views |
| [Intelligence](00-product/feature-intelligence.md) | DRAFT | Learning / reflection |
| [Chat](00-product/feature-chat.md) | DRAFT | Agent chat |

## Trading (`01-trading/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [Strategy spec](01-trading/strategy-spec.md) | READY | STRAT-001 definition, acceptance tests |
| [Risk policy](01-trading/risk-policy.md) | APPROVED (DEC-06) | Safety invariants, limits, emergency controls |
| [Market data policy](01-trading/market-data-policy.md) | DRAFT | Data categories, quality requirements, freshness |
| [Paper trading strategy](01-trading/paper-trading-strategy.md) | APPROVED | What paper proves, bot mode, testing matrix, evidence ladder |
| [Performance and validation](01-trading/performance-and-validation.md) | DRAFT | Metrics, benchmarks, promotion gates |
| [User journeys](01-trading/user-journeys.md) | DRAFT | 6 end-to-end journeys (J1–J6) |
| [VCP detection algorithm](01-trading/vcp-detection-algorithm.md) | DRAFT | Mechanical VCP detection pipeline — SEPA gate, base, contractions, taper, volume, pivot |

## Architecture (`02-architecture/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [Desk, as built](02-architecture/as-built-desk.md) | **AS BUILT** | Routes, shell, and what the browser may decide |
| [Agent, as built](02-architecture/as-built-agent.md) | **AS BUILT** | Hermes startup, capability limits, and cron |
| [Backend, as built](02-architecture/as-built-backend.md) | **AS BUILT** | Web services, PostgreSQL, Redis quote cache, broker |
| [System architecture](02-architecture/system-architecture.md) | DRAFT | Original proposal. The as-built pages describe the code |
| [Agent orchestration](02-architecture/agent-orchestration.md) | DRAFT | Agent roles, state machine, tool boundaries |
| [Runtime agent skills](02-architecture/runtime-agent-skills.md) | APPROVED | 48-skill map, pipeline diagram, MCP dependency matrix |
| [Threat model](02-architecture/threat-model.md) | DRAFT | 10 threats with controls and required negative tests |
| [Implementation architecture](02-architecture/implementation-architecture.md) | DRAFT | DB schema, WAL, state machine, event bus, position tagging, auth |
| [Operational architecture](02-architecture/operational-architecture.md) | DRAFT | External watchdog, IB Gateway mgmt, market data arch, silent death detection |

### Architecture Decision Records (`02-architecture/adrs/`)

| ADR | Status | Decision |
|-----|--------|----------|
| [ADR-0001](02-architecture/adrs/0001-deterministic-execution-boundary.md) | **ACCEPTED** | LLM cannot directly submit live orders |
| [ADR-0002](02-architecture/adrs/0002-paper-live-isolation.md) | **ACCEPTED** | Strict paper/live credential and endpoint separation |
| [ADR-0003](02-architecture/adrs/0003-broker-selection.md) | **SUPERSEDED** | Originally Alpaca — replaced by ADR-0004 |
| [ADR-0004](02-architecture/adrs/0004-multi-broker-architecture.md) | **ACCEPTED** | Multi-broker: IBKR (primary) + Schwab (secondary). Fidelity not viable. |

## Contracts (`03-contracts/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [Broker adapter](03-contracts/broker-adapter.md) | DRAFT | API contract invariants and test scenarios |
| [Domain model](03-contracts/domain-model.md) | DRAFT | Core domain objects and relationships |
| [Trade proposal](03-contracts/trade-proposal.md) | DRAFT | Typed proposal format with required fields |
| [Events](03-contracts/events.md) | DRAFT | Event taxonomy and schema |

## Delivery (`04-delivery/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [Backlog](04-delivery/backlog.md) | DRAFT | Milestones M0–M3 with dependency chains |
| [Quality gates](04-delivery/quality-gates.md) | DRAFT | Gates 0–4 (design → paper → live → expansion) |
| [Stack and environments](04-delivery/stack-and-environments.md) | READY (DEC-09/10) | Technology stack, environments, deployment |
| [Test plan](04-delivery/test-plan.md) | DRAFT | Test strategy and negative path requirements |
| [Agentic SDLC](04-delivery/agentic-sdlc.md) | DRAFT | How AI agents develop this repository. UI work starts at `.agents/skills/ui-ux/`. API and integration work starts at `.agents/skills/be-backend/`. Both are mirrored under `.claude/skills/`. |
| [Agent bootstrap](04-delivery/agent-bootstrap.md) | DRAFT | Agent onboarding procedure |
| [Demo plan](04-delivery/demo-plan.md) | DRAFT | Demonstration and replay procedures |
| [Gap analysis](04-delivery/gap-analysis.md) | **RESOLVED** | 22 gaps across strategy, operations, broker, architecture, testing |
| [UI implementation plan](04-delivery/ui-implementation-plan.md) | DRAFT | ~370h task breakdown: 11 phases, ~160 components, 8-sprint roadmap |
| [Operations](04-delivery/operations.md) | DRAFT | Operational runbooks and incident handling |
| [Traceability](04-delivery/traceability.md) | DRAFT | Requirement → test → evidence mapping |
| [Paper and live feature map](04-delivery/paper-live-feature-map.md) | DRAFT | Which AR-F features are shared, paper-only, or live-only, checked against the web app |
| [Feature to skill coverage](04-delivery/feature-skill-coverage.md) | DRAFT | Which runtime skill owns each AR-F feature, plus the UI and backend development skills |

## Experience (`05-experience/`)

| Document | Status | Purpose |
|----------|--------|---------|
| [UX spec](05-experience/ux-spec.md) | DRAFT | Dashboard, approval UX, mode indicators |
| [Notifications](05-experience/notifications.md) | APPROVED (DEC-13) | Channels, routing, quiet hours, escalation |

## Specifications (`specs/`)

| Spec | Status | Scope |
|------|--------|-------|
| [AR-000](../specs/AR-000-readiness.md) | **READY** | Repository implementation-readiness contract |
| [AR-001](../specs/AR-001-discovery.md) | **READY** | Discover explainable swing setups |
| [AR-002](../specs/AR-002-approved-execution.md) | **READY** | Human-approved order execution |
| [AR-003](../specs/AR-003-position-lifecycle.md) | **READY** | Position and protective order lifecycle |
| [AR-004](../specs/AR-004-risk-controls.md) | **READY** | Deterministic risk and emergency controls |

## Product Skills (`product-skills/`)

56 runtime skill files in the four mode folders (30 common + 5 paper + 5 live + 16 UI/dashboard) + centralized CONFIG.md. Each Hermes instance loads common plus one mode folder (35). See
[`runtime-agent-skills.md`](02-architecture/runtime-agent-skills.md) for the
complete map, pipeline diagram, and MCP tool dependency matrix.

### UI / Dashboard Skills (16)
| Skill | Purpose |
|-------|---------|
| `ui-shell` | App shell, navigation, layout, theme, WebSocket, error boundaries |
| `agent-chat-interface` | Agent conversation UI, @assistant-ui/react, Hermes relay |
| `dashboard-overview` | Landing page with equity, positions, alerts, circuit breakers |
| `dashboard-positions` | Position detail, order lifecycle, trade history, P&L |
| `dashboard-discovery` | Scan results, candidate evaluation, watchlist, regime |
| `dashboard-performance` | Equity curves, R-multiples, MFE/MAE, benchmarks |
| `dashboard-risk` | Circuit breakers, heat map, correlation, sector exposure |
| `dashboard-approval` | Approval form, hash verification, Ed25519 signing |
| `dashboard-orders` | Order tracking, bracket trees, fills, state machines |
| `dashboard-journal` | Journal entries, setup snapshots, pattern recognition |
| `dashboard-health` | Service status, data freshness, cron jobs, reconciliation |
| `dashboard-alerts` | Notification center, categories, preferences, escalation |
| `dashboard-briefing` | Morning/EOD/weekly review displays with navigation |
| `dashboard-replay` | Historical replay, timeline controls, demo scenarios |
| `dashboard-analysis` | One-symbol Decision Brief (AR-F03/F05); Draft Plan never submits |
| `dashboard-audit` | Read-only hash-chained audit log and chain verification |

---

## Governance

- **Owner** approves product tradeoffs, risk values, brokerage choice, live deployment, and credential grants.
- **Product/architecture reviewers** approve requirements and ADRs before coding dependent stories.
- **Independent risk/security review** required for order submission, policy engine, and credential handling.
- Every significant change must trace: `requirement → design/contract → test → evidence → release gate`.
- DRAFT content is a proposal, not authorization.

## Source References

| Resource | URL |
|----------|-----|
| Agent Skills standard | https://agentskills.io/specification |
| IBKR Web API (primary broker) | https://www.interactivebrokers.com/docs/web-api |
| Schwab Trader API (secondary broker) | https://developer.schwab.com |
| schwab-py library | https://schwab-py.readthedocs.io |
| Hermes Agent Framework | (project URL) |

These sources are guidance, not permanent guarantees of broker API behavior or account eligibility.
