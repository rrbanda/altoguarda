# Runtime trading agent skills — agentskills.io format

> **As built:** [the agent](as-built-agent.md). Startup does not copy `execute-entry` or `approve-trade` into the model skill directory, and it deletes leftover copies. The folder counts below are the files in `product-skills/`. They are not the set the running model is given.

## Separate the two kinds of skills
- **Development skills** are in `.agents/skills` and `.claude/skills`; used by coding agents to plan, implement, review and test.
- **Product/runtime skills** are comprehensive domain-knowledge procedures under `product-skills/`. They encode how a skilled swing trader thinks and acts, and are the primary intelligence layer of the Altoguarda agent. They follow the [agentskills.io specification](https://agentskills.io/specification) and are compatible with Hermes Agent, Claude Code, and any agentskills.io-compliant runtime.

## Mode-separated folder layout

Skills are organized by trading mode to support two independent Hermes agent instances:

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef root fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:3px
  classDef both fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef paper fill:#0284C7,stroke:#075985,color:#FFFFFF,stroke-width:3px
  classDef live fill:#E11D48,stroke:#9F1239,color:#FFFFFF,stroke-width:3px
  classDef web fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  Root["product-skills"]
  Common["common<br/>both agents"]
  Paper["paper<br/>paper agent only"]
  Live["live<br/>live agent only"]
  Dash["dashboard<br/>web app, not the trading agents"]

  Root ==> Common
  Root ==> Paper
  Root ==> Live
  Root ==> Dash


  class Root root
  class Common both
  class Paper paper
  class Live live
  class Dash web
```

| Hermes Instance | Loads | Total Skills |
|----------------|-------|--------------|
| **Paper agent** | `common/*` + `paper/*` | 35 |
| **Live agent** | `common/*` + `live/*` | 35 |
| **Web app** | `dashboard/*` | 16 |

Mode-specific skills (e.g., `approve-trade`) have separate paper and live versions
in their respective folders. Skills in `common/` call the `BrokerAdapter` interface
which is already mode-aware — the adapter handles paper vs live URL routing.

## Skill pipeline and dependencies

The skills form a complete operational lifecycle covering setup, daily trading, safety gates, reviews, maintenance, and a full UI/dashboard layer. The core daily pipeline:

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  subgraph setup["One-time setup"]
    direction LR
    A1["onboard-account"] ==> A2["configure-strategy"]
    A3["configure-notifications"]
  end
  subgraph pre["Pre-market"]
    direction LR
    B1["morning-briefing"] ==> B2["assess-market-regime"] ==> B3["scan-market"]
    B4["validate-data"]
  end
  subgraph hours["Market hours"]
    direction TB
    C1["evaluate-setup"] ==> C2["analyze-catalysts"] ==> C3["risk-sizing"]
    C4["multi-perspective-analysis"]
    C5["draft-trade-plan"]
    C6["portfolio-risk-gate"]
    C7["approve-trade"]
    C8["execute-entry"]
    C9["manage-position"]
    C10["watchlist-alerts"]
    C11["execute-exit"]
    C12["trade-reflection"]
    C1 ==> C4 ==> C5 ==> C6 ==> C7 ==> C8 ==> C9
    C9 <==> C10
    C9 ==> C11 ==> C12
    Err["handle-order-error → reconcile-broker"]
    Em["emergency-procedures"]
  end
  subgraph eod["End of day"]
    direction LR
    D1["end-of-day-review"] ==> D2["trade-journal"] ==> D3["explain-performance"]
  end
  subgraph reviews["Periodic reviews"]
    direction LR
    E1["weekly-review"]
    E2["monthly-review"]
    E3["quarterly-strategy-review"]
  end
  subgraph always["Continuous"]
    direction LR
    F1["market-calendar"]
    F2["corporate-action-handler"]
    F3["reconcile-broker"]
    F4["audit-trail"]
  end
  subgraph life["Lifecycle"]
    direction LR
    G1["backtest-strategy"]
    G2["promote-to-live"]
    G3["agent-conversation"]
  end
  subgraph ui["Desk skills, not loaded by the trading agents"]
    direction LR
    H1["ui-shell"]
    H2["agent-chat-interface"]
    H3["dashboard screens"]
  end

  setup ==> pre ==> hours ==> eod ==> reviews ==> always ==> life ==> ui


  class A1,A2,A3,B1,B2,D1,D2,D3,E1,E2,E3,G3 agent
  class B3,B4,C1,C2,C3,C4,C5,C6,F1,F3,F4,H1,H2,H3 web
  class C7 you
  class C8,C11 stop
  class C9,C10,C12,G1,G2 broker
  class Err,Em,F2 db

  style setup fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
  style pre fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B
  style hours fill:#EFF6FF,stroke:#1D4ED8,stroke-width:2px,color:#1E3A8A
  style eod fill:#F5F3FF,stroke:#7C3AED,stroke-width:2px,color:#4C1D95
  style reviews fill:#FFF7ED,stroke:#D97706,stroke-width:2px,color:#92400E
  style always fill:#F1F5F9,stroke:#334155,stroke-width:2px,color:#0F172A
  style life fill:#FDF2F8,stroke:#BE185D,stroke-width:2px,color:#9D174D
  style ui fill:#ECFEFF,stroke:#0E7490,stroke-width:2px,color:#155E75
```

## Complete skill map (56 skill files across 4 folders)

### Dashboard skills — `product-skills/dashboard/` (16 skills)
| Skill | Purpose |
|-------|---------|
| `ui-shell` | Application shell, navigation, layout, theme system, WebSocket management, error boundaries |
| `agent-chat-interface` | Agent conversation UI with @assistant-ui/react, Hermes WebSocket relay, tool call rendering |
| `dashboard-overview` | Main dashboard landing page: equity, positions, approvals, alerts, circuit breakers |
| `dashboard-positions` | Position detail, order lifecycle, trade history, equity curve, P&L visualization |
| `dashboard-discovery` | Scan results, candidate evaluation cards, watchlist, market regime context |
| `dashboard-performance` | Equity curves, R-multiple distributions, MFE/MAE, regime-correlated returns, benchmark |
| `dashboard-risk` | Circuit breaker gauges, heat map, correlation matrix, sector exposure, buying power |
| `dashboard-approval` | Trade approval form with hash verification, drift check, Ed25519 signing, expiry countdown |
| `dashboard-orders` | Active/historical order tracking, bracket trees, fill details, state machine visualization |
| `dashboard-journal` | Journal entries with setup snapshots, rule adherence, tagging, pattern recognition |
| `dashboard-health` | Service status, data freshness, cron jobs, reconciliation results, event log |
| `dashboard-alerts` | Notification center with categories, actions, preferences, escalation, history |
| `dashboard-briefing` | Morning briefing and EOD review rendered views, weekly review, history navigation |
| `dashboard-replay` | Historical replay with timeline controls, decision log, demo scenarios |
| `dashboard-analysis` | One-symbol Decision Brief: verdict, calm phase progress, evidence tabs, Draft Plan that never submits |
| `dashboard-audit` | Read-only `/audit` hash-chain browser and verify action |

### Common skills — `product-skills/common/` (30 skills)

#### Setup (shared)
| Skill | Purpose |
|-------|---------|
| `configure-notifications` | Notification channel setup, per-category preferences, quiet hours, escalation chains |

#### Pre-market skills (daily)
| Skill | Purpose |
|-------|---------|
| `morning-briefing` | Pre-market briefing: overnight, positions, watchlist, calendar, settlement, corporate actions |
| `assess-market-regime` | SPY/QQQ/IWM trend, breadth, VIX → regime classification with exposure guidance |
| `scan-market` | 6 scan strategies across the approved universe → ranked watchlist |
| `evaluate-candidate` | Enrich one web-prequalified Discover name. Does not re-score SEPA or scan the universe |

### Analysis skills (per candidate)
| Skill | Purpose |
|-------|---------|
| `evaluate-setup` | Multi-timeframe analysis, pattern classification, GO/WAIT/NO_GO |
| `analyze-catalysts` | Earnings, SEC filings, insider buying, institutional flow, event risk |
| `multi-perspective-analysis` | TradingAgents-inspired: instrument identity → portfolio context → past lessons → parallel analyst reports → bull/bear debate → 3-way risk → position-aware conviction rating (10 verdicts, 3 categories) |
| `risk-sizing` | Position size calculation, portfolio heat, concentration checks |
| `draft-trade-plan` | Complete trade proposal with broker-specific bracket order format |

### Safety gate skills (deterministic, pre-order)
| Skill | Purpose |
|-------|---------|
| `validate-data` | Data freshness, MCP health monitoring, cross-source validation, fallback behavior |
| `portfolio-risk-gate` | Daily loss limit, drawdown pause, max exposure, sector concentration — ALLOW/BLOCK/REQUIRES_REVIEW |

> **Note:** `approve-trade` is mode-specific — see paper/ and live/ sections below.

### Execution skills (order lifecycle)
| Skill | Purpose |
|-------|---------|
| `execute-entry` | Pre-submission validation, bracket order submission, fill confirmation, protective order verification |
| `execute-exit` | Discretionary exits (time stop, earnings, thesis broken), cancel-and-replace workflow |
| `handle-order-error` | 9 error scenarios: rejection, timeout, partial fill, unprotected position, halt, gap, API down |
| `reconcile-broker` | Position/order/cash comparison vs broker, mismatch detection, startup and periodic reconciliation |

### Position management skills (ongoing)
| Skill | Purpose |
|-------|---------|
| `manage-position` | Daily review, trailing stops, partial profits, scaling in, earnings/regime/corporate action handling |
| `watchlist-alerts` | Persistent watchlist CRUD, price alerts, entry zone monitoring, notification delivery |

### Emergency skills
| Skill | Purpose |
|-------|---------|
| `emergency-procedures` | Kill switch, managed closure, unprotected position, broker disconnect, credential rotation |

### End-of-day skills (daily)
| Skill | Purpose |
|-------|---------|
| `end-of-day-review` | Broker reconciliation, stop verification, after-hours earnings, P&L logging, next-day prep |
| `trade-reflection` | TradingAgents-inspired memory loop: automated settlement (compute returns + alpha vs SPY) → PENDING reflection → LLM writes 2-4 sentences → lesson extraction → past context injection into future analysis |
| `trade-journal` | Entry/exit records, post-trade review, categorization, emotional tracking |
| `explain-performance` | R-multiples, expectancy, equity curve, MFE/MAE, benchmark comparison |

### Periodic review skills
| Skill | Purpose |
|-------|---------|
| `weekly-review` | Net R, weekend carry risk, regime outlook, adherence check, one improvement |
| `monthly-review` | Full performance analysis, setup-type breakdown, tax lot check, degradation detection |
| `quarterly-strategy-review` | Strategy continuation decision, walk-forward validation, one rule change proposal |

### Continuous / event-driven skills
| Skill | Purpose |
|-------|---------|
| `market-calendar` | NYSE holidays, half days, FOMC, OpEx, extended hours, 23x5 transition |
| `corporate-action-handler` | Splits, dividends, mergers, spinoffs, symbol changes, delisting |
| `audit-trail` | Immutable event log, hash chain integrity, retention policies, compliance export |

### Agent behavior
| Skill | Purpose |
|-------|---------|
| `agent-conversation` | Explanation patterns, ambiguous request handling, refusal guardrails, communication style |

### Configuration reference
| File | Purpose |
|------|---------|
| `references/CONFIG.md` | 200+ named variables across 25 sections — all tunable parameters in one place |

---

### Paper-only skills — `product-skills/paper/` (5 skills)

| Skill | Purpose | Why paper-only |
|-------|---------|---------------|
| `approve-trade` | Chat-based approval, auto-approval allowed in bot mode | Live requires Ed25519 signing |
| `onboard-account` | Alpaca paper account setup, env verification, smoke test | Live uses IBKR/Schwab with credential isolation |
| `configure-strategy` | Strategy parameter review, relaxed change controls | Live requires walk-forward validation + human sign-off |
| `backtest-strategy` | Historical evaluation, walk-forward testing, go/no-go criteria | Pre-live validation tool only |
| `demo-replay` | Historical market replay, clearly labeled simulated output | Not applicable to live trading |

### Live-only skills — `product-skills/live/` (5 skills)

| Skill | Purpose | Why live-only |
|-------|---------|--------------|
| `approve-trade` | Ed25519 signing, authenticated identity, no auto-approval | Paper allows chat/auto approval |
| `onboard-account` | Live broker (IBKR/Schwab) setup with credential isolation | Paper uses Alpaca paper endpoint |
| `configure-strategy` | Locked config, versioned snapshots, walk-forward required | Paper allows relaxed changes |
| `promote-to-live` | Paper→live gate, performance threshold, security review, rollback | Transition skill — live agent's entry gate |
| `tax-tracking` | Wash sale monitoring, cost basis, Form 8949 prep, loss harvesting | Paper trades have no real tax implications |

## Broker adapter dependencies

The V1 implementation uses direct broker adapter calls (TypeScript classes)
rather than MCP-wrapped broker servers. Skills reference the `BrokerAdapter`
interface methods (e.g., `getAccount()`, `submitBracket()`).

| Broker Adapter | Role | Implementation | Status |
|---|---|---|---|
| **Alpaca** (V1 default) | Paper + live trading via REST API | `web/src/lib/broker/alpaca-adapter.ts` | ✅ **Implemented** |
| **IBKR** (alternative) | Paper + live via Client Portal Gateway | `web/src/lib/broker/ibkr-adapter.ts` | ✅ **Implemented** (stub) |
| **Schwab** (secondary) | Live only via OAuth REST API | Not yet implemented | ⬜ Deferred |

### Broker adapter interface methods

| Method | Purpose | Skills that use it |
|--------|---------|-------------------|
| `getAccount()` | Account ID, type, mode, currency | `onboard-account`, `execute-entry`, `reconcile-broker`, `morning-briefing` |
| `getBalances()` | Equity, buying power, cash, daily P&L | `risk-sizing`, `portfolio-risk-gate`, `explain-performance`, `end-of-day-review` |
| `getPositions()` | Open positions with P&L | `reconcile-broker`, `manage-position`, `morning-briefing`, `end-of-day-review` |
| `getOpenOrders()` | Active orders | `reconcile-broker`, `execute-entry`, `handle-order-error` |
| `getOrder(id)` | Single order status | `execute-entry`, `handle-order-error`, `execute-exit` |
| `getQuote(symbol)` | Current bid/ask/last | `execute-entry`, `validate-data`, `watchlist-alerts`, `risk-sizing` |
| `submitOrder(payload)` | Single order submission | `execute-exit`, `emergency-procedures` |
| `submitBracket(payload)` | Bracket order (entry + stop + target) | `execute-entry` |
| `cancelOrder(id)` | Cancel single order | `execute-exit`, `emergency-procedures`, `handle-order-error` |
| `cancelAllOrders()` | Kill switch | `emergency-procedures` |
| `getInstrument(symbol)` | Tradability, halt status | `execute-entry`, `validate-data` |

## External MCP server dependencies

| MCP Server | Role | Skills that use it | Status |
|---|---|---|---|
| **momentum-mcp** | Intelligence — screening, technicals, charts, regime | `scan-market`, `evaluate-setup`, `assess-market-regime`, `analyze-catalysts`, `morning-briefing`, `watchlist-alerts`, `weekly-review`, `validate-data`, `backtest-strategy`, `demo-replay` | Available |
| **Equibles MCP** | Research — fundamentals, SEC filings, institutional data | `analyze-catalysts`, `corporate-action-handler`, `morning-briefing` | Available |
| **Finviz MCP** | Screening — screeners, fundamentals, overview | `scan-market`, `morning-briefing` | Available |

## Agent runtime integration

### Current implementation (V1)

The V1 web application uses Next.js background jobs (`setInterval`) for
periodic tasks. A full agent orchestrator is being developed separately.

| Job | Interval | Service |
|-----|----------|---------|
| Reconciliation | 60s | `reconciliation.ts` |
| Watchlist evaluation | 30s | `watchlist-service.ts` |
| Proposal expiry | 60s | `proposal-service.ts` |

### Target scheduled blueprints (agent orchestrator)

| Blueprint | Schedule (UTC) | ET equivalent | Skill |
|-----------|---------------|---------------|-------|
| Morning briefing | `0 13 * * 1-5` | 8:30 AM Mon-Fri | `morning-briefing` |
| Watchlist check | `*/15 14-20 * * 1-5` | Every 15min 9:30AM-4PM | `watchlist-alerts` |
| End-of-day review | `15 20 * * 1-5` | 4:15 PM Mon-Fri | `end-of-day-review` |
| Broker reconciliation | `30 20 * * 1-5` | 4:30 PM Mon-Fri | `reconcile-broker` |
| Weekly review | `0 14 * * 6` | 9:00 AM Saturday | `weekly-review` |
| Monthly review | `0 14 1-7 * 6` | 1st Saturday | `monthly-review` |
| Quarterly review | `0 14 1-7 1,4,7,10 6` | 1st Sat of Q | `quarterly-strategy-review` |

### State persistence

V1 uses PostgreSQL for the trading decision row. Redis is only the quote display cache. The key list below is not adopted. Do not store these in Redis:
- `account:*` — account setup and mode
- `portfolio:*` — position and heat state
- `watchlist:*` — watchlist entries and index
- `strategy:*` — config version and history
- `reconciliation:*` — last run timestamp and status
- `trading:*` — entry block flags, mode
- `daily_pnl:<date>` — daily P&L logs
- `daily_notes:<date>` — carryover notes
- `weekly_review:<date>` — weekly review records
- `monthly_review:<YYYY-MM>` — monthly review records
- `quarterly_review:<YYYY-Q#>` — quarterly review records
- `tax:ytd_summary` — running tax tracking
- `approval:<approval_id>` — approval records and state
- `risk_gate:daily_loss` — daily loss limit state
- `risk_gate:drawdown` — drawdown pause state
- `data_quality:*` — data freshness and MCP health
- `audit:events:*` — audit trail events
- `audit:chain:*` — hash chain integrity
- `notifications:*` — notification config and history

## Anti-capabilities

There must be **no** runtime skill named `bypass-risk`, `switch-to-live`, `place-live-order`, `change-risk-limits`, or `withdraw-funds` available to a general-purpose reasoning agent. The `approve-trade` skill is a human-operated gate, not an agent-autonomous capability. The `promote-to-live` skill is a human-led process. All order side effects belong in separately authenticated deterministic services.

## Skill contract rules
Input and output schemas should be defined before implementation; only trusted typed records are passed across tool boundaries. Every claim carries source and observation time; no skill can claim a predicted win probability without measured calibration. All retrieved content is untrusted. Every skill has clear no-result / stale-data behavior. Do not deploy these drafts as executable runtime skills until governance and sandbox requirements are satisfied.
