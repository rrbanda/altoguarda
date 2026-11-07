# Feature to skill coverage

**Status:** DRAFT
**Date:** 2026-11-03
**Question:** For each PRD feature, which runtime skill is the procedure, and which skill file was actually missing?

This is an inventory of `product-skills/`. It is not permission to trade. Accepted rules win over this note: [AGENTS.md](../../AGENTS.md), [ADR-0001](../02-architecture/adrs/0001-deterministic-execution-boundary.md), [ADR-0002](../02-architecture/adrs/0002-paper-live-isolation.md). Skill format follows [agentskills.io](https://agentskills.io/specification): a directory whose name equals the `name` field, with `name` and `description` in frontmatter. This repo also stores `version`, `license`, and nested `metadata.hermes`, and new skills follow that local convention.

## How a feature gets a skill

A feature needs a skill only when an agent or a screen has a procedure that no `SKILL.md` already owns.

- Trading behavior goes in `product-skills/common/`, `paper/`, or `live/`. Hermes loads `common` plus one mode folder.
- Screen behavior goes in `product-skills/dashboard/`. Those files are not loaded by the trading agents.
- Web-owned deterministic work (Discover SEPA scoring, the risk-gate function, order write-ahead log) is code, not a second agent skill.
- A missing file is not created when the spec would have to be invented. [runtime-agent-skills.md](../02-architecture/runtime-agent-skills.md) forbids skills that bypass risk, switch to live, place a live order, change risk limits, or withdraw funds.

## Coverage by feature

| Feature | Trading procedure | Screen procedure | Result |
|---------|-------------------|------------------|--------|
| AR-F01 Market and session intelligence | `morning-briefing`, `assess-market-regime`, `market-calendar`, `validate-data` | `dashboard-briefing`, `dashboard-health` | Present |
| AR-F01 audit log | `audit-trail` | **`dashboard-audit` added** | The `/audit` page had no UI skill. Health does not describe the hash chain. |
| AR-F02 Discover | `evaluate-candidate` for one prequalified name. Web owns universe, bars, SEPA, score, pivot, and persistence | `dashboard-discovery` | Present. Do not add another scanner. |
| AR-F03 Strategy evaluation and AR-F05 ranking | `multi-perspective-analysis`, with `evaluate-setup` and `analyze-catalysts` | **`dashboard-analysis` added** | The Decision Brief had no UI skill. |
| AR-F04 Catalysts | `analyze-catalysts` | Shown inside Discover detail and Analysis evidence | Present |
| AR-F06 Trade proposal | `draft-trade-plan`, `risk-sizing` | `dashboard-approval` for the queue. `/approvals` redirects to `/proposals` | Present |
| AR-F07 Risk gateway | `portfolio-risk-gate`. The web `evaluateRiskGate` function is the deterministic check | `dashboard-risk` | Present. Gap-risk sizing lives in `risk-sizing`, not a new skill. |
| AR-F08 Human approval | `paper/approve-trade` or `live/approve-trade` | `dashboard-approval` | Present. Live Ed25519 is specified on the live skill and is not a missing skill file. |
| AR-F09 Paper execution and AR-F10 Live execution | `execute-entry`, `execute-exit`, `handle-order-error`, `reconcile-broker` | `dashboard-orders` | Present. The adapter chooses the account. |
| AR-F11 Position lifecycle | `manage-position`, `emergency-procedures` | `dashboard-positions` | Present |
| AR-F12 Reporting | `explain-performance`, `trade-reflection`, `trade-journal`, `end-of-day-review`, weekly / monthly / quarterly reviews | `dashboard-performance`, `dashboard-journal` | Present. Shipped route is `/reflections`. `/journal` redirects. |
| AR-F13 Alerts | `watchlist-alerts`, `configure-notifications` | `dashboard-alerts` | Present. `/watchlist` is not the Discover board. |
| AR-F14 Chat | `agent-conversation` | `agent-chat-interface` | Present. Chat cannot approve, submit, or change mode. |
| AR-F15 Historical evaluation | `paper/backtest-strategy` | None. Performance spec says the backtest UI is not built | Skill exists. No UI skill was added, because there is no accepted screen contract beyond the paper skill. |
| AR-F16 Demo / replay | `paper/demo-replay` | `dashboard-replay` | Present as procedures. The replay page is still a non-functional placeholder in the intelligence spec. |
| Paper account, strategy, bot approval | `paper/onboard-account`, `paper/configure-strategy`, paper `approve-trade` | Settings is a read-only server display inside `ui-shell` | Present |
| Live promotion, tax, locked strategy | `live/promote-to-live`, `live/tax-tracking`, `live/configure-strategy`, live `approve-trade` | No separate pages | Skills exist. Building the pages is product work, not a missing procedure. |

`scan-market` remains the agent-led pre-market scan in the runtime map. Discover's locked path does not use it for bulk SEPA scoring. Both files stay. A third scan skill would contradict [feature-discovery.md](../00-product/feature-discovery.md).

## Skills added

| Skill | Folder | Why this folder |
|-------|--------|-----------------|
| `dashboard-analysis` | `dashboard/` | Shared screen. Paper and live use the same brief. Draft Plan copy follows server `TRADING_MODE`. |
| `dashboard-audit` | `dashboard/` | Shared screen. The log records whichever mode produced the event. |

Agent load counts do not change: 30 `common` plus 5 mode skills. Dashboard files are not mounted on Hermes.

## Deliberately not added

| Idea | Why it would be wrong |
|------|------------------------|
| Settings skill that edits mode, risk, or notifications | `ui-shell` already says Settings is read-only and mode is server-controlled. The notification switches on the page are hardcoded and do not save. The procedures are `configure-strategy` and `configure-notifications`. |
| `dashboard-reflections` | `dashboard-journal` plus `trade-reflection` already own post-trade learning. A second skill would split one loop. |
| Live-only Analysis skill | OD-AN-05 is the same BUY / STRONG_BUY rule with a different error code. |
| Skill to switch mode, sign a live order, or loosen DEC-06 | Forbidden by the runtime skill contract and ADR-0001. |
| Copies under `product-skills/` root | `multi-perspective-analysis` and `trade-reflection` there duplicate `common/`. They are not a load path. |

## Count correction

On 2026-11-03 the tree has 30 `common` skill files, including `evaluate-candidate`, which older "28 skill" headings omitted. `paper/` has 5 and `live/` has 5. `dashboard/` has 16 after the two additions. Two root duplicates sit outside the four folders. [ADR-0004](../02-architecture/adrs/0004-multi-broker-architecture.md) still draws 28 common skills. That diagram was not amended. The living map is [runtime-agent-skills.md](../02-architecture/runtime-agent-skills.md).

Three existing live skills use a frontmatter `name` that differs from the directory: `approve-trade-live`, `onboard-account-live`, and `configure-strategy-live`. The Agent Skills spec says `name` must match the directory. Those names were left as they are so the live agent keeps its current identifiers. `dashboard-analysis` and `dashboard-audit` match their directories.

## Development skills for the web UI

Coding agents that change `web/src` use a different set, mirrored in `.agents/skills/` and `.claude/skills/`:

| Skill | Role |
|-------|------|
| `ui-ux` | SDLC procedure and the index of every UI skill. `web/src` wins over `product-skills/dashboard/` when they disagree. |
| `web-ui-shell` | Header, sidebar, command palette, tokens, and the two mode flags, as built. |
| `web-ui-surfaces` | Every route, its file, and its data hook. |
| `ui-overview` through `ui-login` | One procedure per screen, named in `ui-ux`. |
| `ui-charts`, `ui-feedback`, `ui-accessibility`, `ui-motion` | Shared chart, async-state, keyboard, and motion procedures. |

Those files are not loaded by Hermes.

## Development skills for the backend

Coding agents that change routes, services, or integrations use the same two trees. `be-backend` is the index. Each row is the as-built procedure. `web/src` wins when a product skill describes a different call.

| Skill | Owns |
|-------|------|
| `be-auth` | API key, GitHub OAuth, passphrase cookie, and the routes that skip `requireAuth`. |
| `be-postgres` | Lazy Drizzle pool and schema. |
| `be-redis` | ioredis and the keys already in use. |
| `be-broker` | `BrokerAdapter` and `getBroker`. Alpaca wins when its keys are set. |
| `be-alpaca` | Alpaca REST, the paper-versus-live URL guard, and the websocket. |
| `be-ibkr` | Client Portal gateway, conid resolution, and the token bucket. |
| `be-hermes` | `HERMES_API_URL` completions and the dashboard client. momentum-mcp stays on the Hermes side. |
| `be-orders` | Brackets, the write-ahead log, and the state machine. |
| `be-proposals` | Create, approve, reject, expiry, and the approval hash. |
| `be-risk` | `evaluateRiskGate`, circuit breakers, and the Redis trading gate. |
| `be-discover` | Universe, SEPA, score, and candidate transitions. |
| `be-analysis` | Trigger, stream, persisted runs, and draft-proposal. |
| `be-reconcile` | Startup, periodic, and end-of-day broker compare. |
| `be-jobs` | The four in-process intervals. |
| `be-audit` | `recordAuditEvent` and `verifyHashChain`. |
| `be-market` | Quotes, bars, clock, movers, news, and regime. |
| `be-alerts` | Alert dedup and watchlist evaluation. |
| `be-settlement` | Closed-position reflections. |
| `be-health` | Service probes. `/api/health` and `/api/health/broker` are unauthenticated. |
| `be-briefings` | Agent-posted MORNING, EOD, WEEKLY, MONTHLY, and QUARTERLY notes. |
| `be-performance` | Stats from `positions` rows with status `CLOSED`. |
| `be-journal` | Operator journal CRUD. Separate from reflections. |
| `be-portfolio` | Account, positions, history, activities, corporate actions, and the existing close and account-config writes. |
| `be-settings` | Read-only mode, bot mode, and strategy config, plus the kill switch. |
| `be-events` | In-process listeners and `pg_notify`. Not the audit chain. |

No skill was added for Schwab. The repo has no adapter. No skill was added that submits a live order outside `be-orders`.
