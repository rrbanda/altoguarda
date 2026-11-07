# Paper and live feature map

**Status:** DRAFT
**Date:** 2026-11-03
**Method:** Inventory of the PRD, accepted ADRs, feature specs, `product-skills/`, and the web app. No broker session was run. This document does not authorize live orders.

**Governs the split:** [ADR-0002](../02-architecture/adrs/0002-paper-live-isolation.md) (accepted). One strategy, approval, and risk model. Separate credentials, accounts, secrets, execution permissions, audit namespaces, and dashboard indicators. Default mode is PAPER. Live enablement needs owner authorization. Paper fills are not evidence of live fills.

**Capability list:** [PRD](../00-product/prd.md) AR-F01–AR-F16. The PRD is still DRAFT.

## How to read this

A feature is **common** when both modes expose the same capability and the same safety rule. The mode chooses the account, credentials, badge, and audit namespace.

A feature is **unique** when the other mode does not have it.

A few jobs exist in both modes and follow different rules. Those are listed on their own, because calling them either fully common or fully unique would be wrong.

Two words are used for every row:

- **Specified** means a spec or skill says it.
- **In the app** means a route, service, or page in `web/` implements it. Skill prose alone is not the app.

Server mode is `TRADING_MODE`. [web/src/lib/server/trading-mode.ts](../../web/src/lib/server/trading-mode.ts) returns LIVE only when that variable is `LIVE`. Every other value, including an unset variable, is PAPER. The header badge and the chat footer read a browser `localStorage` flag in [TradingModeProvider](../../web/src/providers/TradingModeProvider.tsx). That flag does not change the account. Settings, Analysis Draft Plan, approval, and the Alpaca URL check use the server variable.

## Common features

These are the same product in paper and in live.

| ID | Feature | What is the same | In the app |
|---|---|---|---|
| AR-F01 | Market and session intelligence | Regime, session clock, data health, briefings, audit trail. | `/health`, `/briefings`, `/audit`, `/api/market/clock`, `/api/market/regime`, `/api/health`, `/api/briefings`, `/api/audit`. [feature-intelligence.md](../00-product/feature-intelligence.md) still marks Hermes-written briefings as unwired. |
| AR-F02 | Discover | Universe scan, SEPA pipeline, explanations, handoff to a human proposal. | Implemented per [feature-discovery.md](../00-product/feature-discovery.md). Pages and APIs under `/discover`. Paper is the first place it is validated. The live skill mirror is deferred. The feature is still the same feature. |
| AR-F03 | Strategy evaluation | One-symbol analysis: analysts, debate, risk discussion, conviction. Does not submit orders. | `/analysis` and `/api/analysis/*`. Paper acceptance is AN-P1–AN-P9. |
| AR-F04 | Catalyst screening | Earnings and scheduled events with provenance, inside Discover and Analysis. | Partial. No separate catalyst product. The intelligence spec says earnings context arrives through analysis tools. |
| AR-F05 | Opportunity ranking | Five-tier conviction. Draft Plan is allowed for BUY and STRONG_BUY only. | Same predicate in [draft-plan-gate.ts](../../web/src/lib/analysis/draft-plan-gate.ts) for both modes. The error code and the on-screen sentence differ. See below. |
| AR-F06 | Trade proposal | Exact symbol, side, quantity, entry, stop, target, expiry, and rationale. | `/proposals` and `/api/proposals`. `/approvals` redirects to the pending proposals tab. |
| AR-F07 | Risk-policy gateway | Deterministic block before capital is added. The agent cannot override it. | [risk-engine.ts](../../web/src/lib/services/risk-engine.ts) blocks a new proposal on portfolio heat, max positions, and existing exposure to the same symbol. Circuit-breaker status covers daily loss, drawdown, heat, and position count. `/risk`. The draft spec's 12-check table is wider than this function. |
| AR-F08 | Human approval | Authenticated approval of a payload, with expiry and an entry-price drift check, then bracket submission. | [proposal-service.ts](../../web/src/lib/services/proposal-service.ts): SHA-256 over proposal id, symbol, side, entry, stop, target, and quantity; drift default 2%; proposal TTL and approval TTL. A logged-in session can approve in either server mode. |
| AR-F09 and AR-F10 | Broker execution | One order lifecycle: write-ahead log, bracket (entry, stop, target), submit, track, reconcile. | [order-service](../../web/src/lib/services/order-service.ts) stores the server mode on the order. Alpaca and IBKR adapters implement the same broker interface. Schwab is specified and has no adapter. |
| AR-F11 | Position lifecycle | Open, partial, and closed state; protective orders; discretionary exits need a new approval. Kill switch cancels pending entries and keeps protective stops. | `/positions`, `/orders`, reconciliation services, `POST /api/settings/kill-switch`. |
| AR-F12 | Reporting | Broker-backed P&L, R-multiples, reflections, benchmark context. | `/performance`, `/reflections`, `/api/performance/*`, `/api/reflections`, `/api/settlement`. `/journal` redirects to reflections. |
| AR-F13 | Alerts and watchlist | Deduplicated trade, risk, data, system, and watchlist alerts. | `/alerts`, `/watchlist`, and their APIs. |
| AR-F14 | Agent chat | Explain, scan, analyze, and draft. Chat cannot approve, submit, change mode, or change risk limits. | `/chat`, `/api/chat`, `/api/threads`. The system prompt uses the server mode. The footer label uses the browser flag. |

The dashboard is one web app. These routes do not fork into a paper app and a live app: Overview, Discover, Analysis, Watchlist, Proposals, Orders, Positions, Performance, Reflections, Risk, Health, Alerts, Briefings, Audit, Settings, Chat, and Login.

### Common agent procedures

[ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md) runs two Hermes instances. Both load `product-skills/common/`. On disk that directory has **30** skill files:

`agent-conversation`, `analyze-catalysts`, `assess-market-regime`, `audit-trail`, `configure-notifications`, `corporate-action-handler`, `draft-trade-plan`, `emergency-procedures`, `end-of-day-review`, `evaluate-candidate`, `evaluate-setup`, `execute-entry`, `execute-exit`, `explain-performance`, `handle-order-error`, `manage-position`, `market-calendar`, `monthly-review`, `morning-briefing`, `multi-perspective-analysis`, `portfolio-risk-gate`, `quarterly-strategy-review`, `reconcile-broker`, `risk-sizing`, `scan-market`, `trade-journal`, `trade-reflection`, `validate-data`, `watchlist-alerts`, `weekly-review`.

`execute-entry` and `execute-exit` do not branch on mode. `draft-trade-plan` is common and contains the paper-only auto-approve step. `explain-performance` and `audit-trail` label results with whichever mode produced them.

[runtime-agent-skills.md](../02-architecture/runtime-agent-skills.md) and ADR-0004 say 28 common skills. The tables in the runtime map name 29 and omit `evaluate-candidate`. The folder comment in that map says 30, which matches the tree.

`product-skills/dashboard/` has 16 UI skills, including `dashboard-analysis` and `dashboard-audit`. Agents do not load them. They describe the shared web app. `dashboard-replay` describes AR-F16, which is paper-only as an agent procedure.

## Same feature, different rules

| Job | Paper rule | Live rule | In the app |
|---|---|---|---|
| Approval | Chat approval is accepted. Auto-approve is allowed when `PAPER_AUTO_APPROVE=true`. Risk gates still run. Skill: `product-skills/paper/approve-trade` (`name: approve-trade`). | Ed25519 signature through the execution gateway. Chat text is not an approval. Auto-approve is forbidden. Skill: `product-skills/live/approve-trade` (`name: approve-trade-live`). | Shared hash, drift, and expiry. `POST /api/proposals/[id]/approve` refuses `approvedBy: bot-mode-auto` when the server mode is LIVE. The `approvals.signature` column exists. [auth.ts](../../web/src/lib/auth.ts) calls Ed25519 future work. The approve path does not verify a signature in either mode. |
| Account connection | Alpaca paper URL is the V1 default. IBKR paper uses gateway port 4002. Skill: `product-skills/paper/onboard-account`. | Separate deployment, separate credentials, a passed promote-to-live gate, and an Ed25519 key before onboarding. Skill: `product-skills/live/onboard-account` (`name: onboard-account-live`). | `GET /api/settings/mode` reports the server mode, broker, and a masked account id. The response says the server controls the mode. The page cannot switch it. |
| Strategy configuration | Parameters can be changed while testing. Skill: `product-skills/paper/configure-strategy`. | Changes are quarterly, versioned, and require walk-forward validation plus human sign-off. Skill: `product-skills/live/configure-strategy` (`name: configure-strategy-live`). | `/settings` shows one strategy configuration in both modes. No live lock is implemented. |
| Draft Plan copy | Non-BUY convictions show a muted "unavailable" state and return `CONVICTION_BLOCKED`. | The same convictions show a live-mode block and return `LIVE_CONVICTION_BLOCKED`. | The allow/block decision is one function. HOLD, UNDERWEIGHT, SELL, and missing conviction cannot draft a plan in either mode. |
| Broker target | Orders go to the paper account. Alpaca live host `api.alpaca.markets` is rejected when `TRADING_MODE=PAPER`. | Orders go to the live account after promotion. | Alpaca enforces that one direction in [alpaca-adapter.ts](../../web/src/lib/broker/alpaca-adapter.ts). A LIVE server value with a paper Alpaca URL is accepted. IBKR sets mode from an account id that starts with `D` or a paper account type. It does not apply the Alpaca URL guard. |

Shared approval details inside both approve-trade skills: which actions need approval, bracket children can be pre-authorized, 30-minute expiry, SHA-256 binding, and the 2% drift check.

## Paper only

| Item | What it is | In the app |
|---|---|---|
| AR-F15 Historical evaluation | Point-in-time strategy tests with declared bias, coverage, and cost limits. Agent skill `product-skills/paper/backtest-strategy`. A passing backtest is not permission to go live. | [feature-performance.md](../00-product/feature-performance.md) marks historical backtesting not built. No backtest route. |
| AR-F16 Demo / replay | A labeled historical replay of the full lifecycle. Agent skill `product-skills/paper/demo-replay`. | [feature-intelligence.md](../00-product/feature-intelligence.md) marks the replay page as a non-functional placeholder. There is no `/replay` page. The word "replay" in the analysis stream and the order write-ahead log is catch-up of events, not this feature. |
| Bot mode | Autonomous paper approval when `TRADING_MODE=PAPER` and `PAPER_AUTO_APPROVE=true`. Specified in [paper-trading-strategy.md](../01-trading/paper-trading-strategy.md). Live cannot enable it. | `GET /api/settings/bot-mode` reports it. The approve route enforces the paper-only condition. |

## Live only

| Item | What it is | In the app |
|---|---|---|
| Promote to live | Quality Gate 3: owner sign-off, isolated live credentials, bounded size, and one controlled approved test trade. Agent skill `product-skills/live/promote-to-live`. The agent must not run this alone. | [feature-execution.md](../00-product/feature-execution.md) marks live promotion gates not built. No promote route. |
| Tax tracking | Wash-sale window, cost basis, holding period, and Form 8949 preparation. Agent skill `product-skills/live/tax-tracking`. It records data and does not give tax advice. | No tax route or page. Common skills `monthly-review`, `manage-position`, `corporate-action-handler`, `trade-journal`, and `audit-trail` still tell the agent to call `tax-tracking`. |
| Ed25519 approval | Additional signature on the shared approval. Required by the live skill and ADR-0004. | Reserved column. Not checked. |
| Schwab | Live broker only. ADR-0004 says Schwab has no paper trading API. | No Schwab adapter. |
| Later analysis warnings | [feature-analysis.md](../00-product/feature-analysis.md) lists stale-analysis warnings and a stricter risk-panel consensus as later live scope. | Not built. The conviction gate that did ship is the shared BUY / STRONG_BUY rule, not a second live rule. |

OD-AN-04 allows an ad-hoc ticker in paper. It does not forbid an ad-hoc ticker in live. OD-AN-02 says Analysis is not mandatory before every paper proposal. It does not add a live-only requirement that Analysis must run first.

## Accuracy notes

These are mismatches between accepted or draft documents and the tree. They are recorded so this map is not read as a claim that every specified control already runs.

- AR-002 requires an approval bound to account and mode. `computeApprovalHash` does not include account or mode.
- AR-002 requires a paper credential to fail if it is aimed at a live submission, including when the UI says LIVE. The Alpaca constructor does that for a live URL while the server mode is PAPER. The header badge can still say LIVE from `localStorage` without changing `TRADING_MODE`. The provider comment says stored LIVE must not be restored; the hydrate path restores it.
- Feature execution and feature intelligence specify a third mode, `DISABLED`, that blocks submission. The server helper has only PAPER and LIVE. The implemented stop for new entries is the kill switch and trading gate, which is separate from `TRADING_MODE`.
- The proposals feature spec lists 12 risk checks, including a DISABLED-mode check. `evaluateRiskGate` implements heat, position count, and same-symbol exposure. `createProposal` and `approveProposal` also call entry preflight: the PostgreSQL gate must be open, reconciliation must be clean and under 5 minutes old, and the regime snapshot must be under 15 minutes old and not OFF. Approve and order submit also require a broker quote under 60 seconds old. `approvedBy` `bot-mode-auto` is refused when `TRADING_MODE=LIVE`.
- [feature-analysis.md](../00-product/feature-analysis.md) says live conviction locks are not required yet, and also says OD-AN-05 shipped. The code matches OD-AN-05: both modes block Draft Plan unless conviction is BUY or STRONG_BUY.
- [paper-mode-gap-analysis.md](paper-mode-gap-analysis.md) is a 2026-11-01 snapshot. It is not the source for this map.

## What this map does not decide

Live trading still needs the owner authorization in [quality-gates.md](quality-gates.md) Gate 3. Nothing here changes risk limits, approval policy, or broker permissions.
