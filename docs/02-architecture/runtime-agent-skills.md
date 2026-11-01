# Runtime trading agent skills — agentskills.io format

## Separate the two kinds of skills
- **Development skills** are in `.agents/skills` and `.claude/skills`; used by coding agents to plan, implement, review and test.
- **Product/runtime skills** are comprehensive domain-knowledge procedures under `product-skills/`. They encode how a skilled swing trader thinks and acts, and are the primary intelligence layer of the SwingRB agent. They follow the [agentskills.io specification](https://agentskills.io/specification) and are compatible with Hermes Agent, Claude Code, and any agentskills.io-compliant runtime.

## Skill pipeline and dependencies

The 48 skills form a complete operational lifecycle covering setup, daily trading, safety gates, reviews, maintenance, and a full UI/dashboard layer. The core daily pipeline:

```
                    ┌─────────────────────────────────────────────────────────────┐
                    │                 ONE-TIME SETUP                              │
                    │  onboard-account → configure-strategy                      │
                    │  configure-notifications                                    │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │              PRE-MARKET (8:00-9:30 AM ET)                   │
                    │  morning-briefing → assess-market-regime → scan-market      │
                    │        └── validate-data (data quality gate)                │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │            MARKET HOURS (9:30 AM - 4:00 PM ET)              │
                    │                                                             │
                    │  evaluate-setup → analyze-catalysts → risk-sizing           │
                    │        │                                                    │
                    │        ▼                                                    │
                    │  draft-trade-plan                                           │
                    │        │                                                    │
                    │        ▼                                                    │
                    │  portfolio-risk-gate (deterministic ALLOW/BLOCK)            │
                    │        │                                                    │
                    │        ▼                                                    │
                    │  approve-trade (human approval with hash binding)           │
                    │        │                                                    │
                    │        ▼                                                    │
                    │  validate-data → execute-entry                              │
                    │        │                                                    │
                    │        ▼                                                    │
                    │  manage-position ←→ watchlist-alerts                        │
                    │        │                                                    │
                    │        ▼ (when needed)                                      │
                    │  execute-exit                                               │
                    │                                                             │
                    │  Error path: handle-order-error → reconcile-broker          │
                    │  Emergency: emergency-procedures                            │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │            END OF DAY (4:00-5:00 PM ET)                     │
                    │  end-of-day-review → trade-journal → explain-performance    │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │                PERIODIC REVIEWS                             │
                    │  weekly-review (Saturday)                                   │
                    │  monthly-review (1st Saturday of month)                     │
                    │  quarterly-strategy-review (Jan/Apr/Jul/Oct)                │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │            CONTINUOUS / EVENT-DRIVEN                        │
                    │  market-calendar  corporate-action-handler  tax-tracking    │
                    │  reconcile-broker  audit-trail  validate-data               │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │                LIFECYCLE / SPECIAL                          │
                    │  backtest-strategy  promote-to-live  demo-replay            │
                    │  agent-conversation                                         │
                    └──────────────────────┬──────────────────────────────────────┘
                                           │
                    ┌──────────────────────▼──────────────────────────────────────┐
                    │                 UI / DASHBOARD LAYER                        │
                    │                                                             │
                    │  ui-shell (layout, nav, theme, WebSocket)                   │
                    │  agent-chat-interface (conversation, tool rendering)         │
                    │                                                             │
                    │  dashboard-overview    dashboard-positions                   │
                    │  dashboard-discovery   dashboard-performance                 │
                    │  dashboard-risk        dashboard-approval                   │
                    │  dashboard-orders      dashboard-journal                    │
                    │  dashboard-health      dashboard-alerts                     │
                    │  dashboard-briefing    dashboard-replay                     │
                    └────────────────────────────────────────────────────────────┘
```

## Complete skill map (48 skills)

### UI / Dashboard skills (14 skills)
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

### Setup skills (run once)
| Skill | Purpose |
|-------|---------|
| `onboard-account` | IBKR/Schwab account connection, broker adapter configuration, MCP setup, smoke test |
| `configure-strategy` | Strategy parameter approval, CONFIG.md review, versioned snapshot, controlled changes |
| `configure-notifications` | Notification channel setup, per-category preferences, quiet hours, escalation chains |

### Pre-market skills (daily)
| Skill | Purpose |
|-------|---------|
| `morning-briefing` | Pre-market briefing: overnight, positions, watchlist, calendar, settlement, corporate actions |
| `assess-market-regime` | SPY/QQQ/IWM trend, breadth, VIX → regime classification with exposure guidance |
| `scan-market` | 6 scan strategies across the approved universe → ranked watchlist |

### Analysis skills (per candidate)
| Skill | Purpose |
|-------|---------|
| `evaluate-setup` | Multi-timeframe analysis, pattern classification, GO/WAIT/NO_GO |
| `analyze-catalysts` | Earnings, SEC filings, insider buying, institutional flow, event risk |
| `risk-sizing` | Position size calculation, portfolio heat, concentration checks |
| `draft-trade-plan` | Complete trade proposal with broker-specific bracket order format |

### Safety gate skills (deterministic, pre-order)
| Skill | Purpose |
|-------|---------|
| `validate-data` | Data freshness, MCP health monitoring, cross-source validation, fallback behavior |
| `portfolio-risk-gate` | Daily loss limit, drawdown pause, max exposure, sector concentration — ALLOW/BLOCK/REQUIRES_REVIEW |
| `approve-trade` | Approval hash binding, authenticated identity, expiry, drift invalidation, state machine |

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
| `tax-tracking` | Wash sale monitoring, cost basis, holding periods, Form 8949 prep, loss harvesting |
| `audit-trail` | Immutable event log, hash chain integrity, retention policies, compliance export |

### Lifecycle / special skills
| Skill | Purpose |
|-------|---------|
| `backtest-strategy` | Historical evaluation, walk-forward testing, bias declaration, go/no-go criteria |
| `promote-to-live` | Paper→live gate, performance threshold, security review, graduated exposure, rollback |
| `demo-replay` | Historical market replay through the full pipeline, clearly labeled simulated output |
| `agent-conversation` | Explanation patterns, ambiguous request handling, refusal guardrails, communication style |

### Configuration reference
| File | Purpose |
|------|---------|
| `references/CONFIG.md` | 200+ named variables across 25 sections — all tunable parameters in one place |

## MCP server dependencies

| MCP Server | Role | Skills that use it | Key tools | Status |
|---|---|---|---|---|
| **IBKR Broker MCP** (primary) | Broker — account, orders, positions, market data | `execute-entry`, `execute-exit`, `handle-order-error`, `reconcile-broker`, `manage-position`, `risk-sizing`, `morning-briefing`, `end-of-day-review`, `onboard-account`, `emergency-procedures`, `explain-performance`, `validate-data`, `portfolio-risk-gate`, `promote-to-live` | `get_account`, `get_positions`, `get_orders`, `submit_order`, `cancel_order`, `get_order`, `get_contract`, `get_market_data`, `get_portfolio_history` | **Needs building** — wrap IBKR Web API |
| **Schwab Broker MCP** (secondary) | Broker — account, orders, positions, market data | Same as IBKR (via broker adapter interface) | `get_account`, `get_positions`, `get_orders`, `place_order`, `cancel_order`, `get_quotes`, `get_price_history` | **Needs building** — wrap Schwab Trader API |
| **momentum-mcp** | Intelligence — screening, technicals, charts, regime, research | `scan-market`, `evaluate-setup`, `assess-market-regime`, `analyze-catalysts`, `morning-briefing`, `watchlist-alerts`, `weekly-review`, `validate-data`, `backtest-strategy`, `demo-replay` | `analyze_technicals`, `scan_screen`, `screen_vcp`, `screen_pead`, `screen_canslim`, `generate_chart`, `scan_market_breadth`, `scan_sector_rotation`, `fetch_ticker_news`, `get_earnings_calendar`, `get_sec_filings`, `get_fundamentals`, `detect_macro_regime`, `backtest_strategy` | Available |
| **Equibles MCP** | Research — fundamentals, SEC filings, institutional data | `analyze-catalysts`, `corporate-action-handler`, `morning-briefing` | SEC filings, 13F holdings, fundamentals, insider transactions | Available |
| **Finviz MCP** | Screening — screeners, fundamentals, overview | `scan-market`, `morning-briefing` | Stock screeners, fundamentals, market calendar | Available |

> **Note:** IBKR and Schwab MCP servers must be built or sourced. They wrap the
> broker adapter interface (see [broker-adapter.md](../03-contracts/broker-adapter.md))
> and expose tools via the Model Context Protocol. The adapter interface ensures
> skill code never contains broker-specific logic — only the MCP server does.

## Hermes Agent integration

### Scheduled blueprints (cron)

| Blueprint | Schedule (UTC) | ET equivalent | Skill |
|-----------|---------------|---------------|-------|
| Morning briefing | `0 13 * * 1-5` | 8:30 AM Mon-Fri | `morning-briefing` |
| Watchlist check | `*/15 14-20 * * 1-5` | Every 15min 9:30AM-4PM | `watchlist-alerts` |
| End-of-day review | `15 20 * * 1-5` | 4:15 PM Mon-Fri | `end-of-day-review` |
| Broker reconciliation | `30 20 * * 1-5` | 4:30 PM Mon-Fri | `reconcile-broker` |
| Weekly review | `0 14 * * 6` | 9:00 AM Saturday | `weekly-review` |
| Monthly review | `0 14 1-7 * 6` | 1st Saturday | `monthly-review` |
| Quarterly review | `0 14 1-7 1,4,7,10 6` | 1st Sat of Q | `quarterly-strategy-review` |

### Persistent memory keys

Skills use Hermes persistent memory for state across sessions:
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
