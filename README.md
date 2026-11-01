<p align="center">
  <h1 align="center">SwingRB</h1>
  <p align="center">
    Your AI trading copilot — scans the market, finds swing trade setups,<br>
    manages your risk, and only trades when <strong>you</strong> approve.
  </p>
</p>

<p align="center">
  <a href="#what-does-it-do"><strong>What It Does</strong></a> ·
  <a href="#how-it-works"><strong>How It Works</strong></a> ·
  <a href="#safety-first"><strong>Safety</strong></a> ·
  <a href="#system-overview"><strong>Architecture</strong></a> ·
  <a href="docs/00-product/open-decisions.md"><strong>Decisions</strong></a>
</p>

---

## What Does It Do?

**SwingRB is an AI assistant that helps you swing trade US stocks using your existing Interactive Brokers or Charles Schwab account.**

Instead of spending hours every morning scanning charts, checking earnings calendars, and calculating position sizes, SwingRB does that work for you — then presents you with a clear trade proposal to approve or reject. Nothing happens to your money without your explicit say-so.

### The daily experience

**☀️ Before the market opens**, SwingRB:
- Checks the market health (are conditions favorable for new trades?)
- Scans thousands of stocks for high-quality setups
- Reviews your open positions (are stops still in place? any earnings coming?)
- Delivers a morning briefing to your dashboard

**📊 During market hours**, when it finds a setup:
- Evaluates the stock against 8 proven technical criteria
- Calculates exactly how many shares to buy and where to place your stop
- Constructs a complete trade plan: entry price, stop-loss, profit target
- **Sends you a proposal to review and approve** — with one-click execution

**🌙 After the close**, SwingRB:
- Verifies all your stops are still in place at the broker
- Logs the day's results and updates your trade journal
- Checks for after-hours earnings that might affect your positions
- Prepares notes for tomorrow

### What makes it different

| Traditional approach | With SwingRB |
|---------------------|-----------------|
| Manually scan charts for hours | AI scans 3,000+ stocks in minutes |
| Forget to check earnings dates | Automatic earnings blackout protection |
| Emotional position sizing | Rule-based sizing: never risk more than 0.75% per trade |
| Miss your stop-loss | Broker-confirmed stop on every position, verified daily |
| Lose track of trades | Automatic journal with R-multiples and lessons |
| No idea if strategy works | Built-in performance tracking with expectancy analysis |

### Who is it for?

SwingRB is designed for **one person** — a self-directed trader who:
- Has an existing IBKR or Schwab brokerage account (or is willing to open one)
- Wants to swing trade US equities (hold 2-20 days)
- Believes in a systematic, rule-based approach rather than gut-feel trading
- Wants AI to do the research but keeps full control over every order
- Has at least $25,000 to avoid pattern day trader restrictions

It is **not** a black-box algorithm that trades for you. You see everything it does and why. You approve every trade. You can override or ignore any suggestion.

---

## How It Works

**The AI proposes. You approve. Deterministic code executes.**

```
   AI scans the market
        ↓
   Finds a promising setup
        ↓
   Calculates risk and position size
        ↓
   Drafts a trade plan (entry, stop, target)
        ↓
   Runs safety checks (risk limits, data quality, portfolio heat)
        ↓
   Sends you the proposal  ← YOU ARE HERE
        ↓
   You review and approve (or reject)
        ↓
   System places the bracket order at your broker
        ↓
   Monitors the position, trails stops, manages exits
        ↓
   Logs everything in your trade journal
```

You interact with SwingRB through a **web dashboard** that shows your positions, performance, and pending proposals, plus a **chat interface** where you can ask questions like "Why did you pick AAPL?" or "What's my risk exposure right now?"

---

## Safety First

SwingRB treats your money as at risk and is built to protect it:

- **You approve every live trade.** The AI cannot spend your money without your cryptographic authorization.
- **Every position has a stop-loss.** Verified at the broker, checked daily. If a stop is ever missing, the system alerts you immediately.
- **Risk limits are enforced automatically.** Even if you approve a trade, it's blocked if it would exceed your daily loss limit (2%), drawdown threshold (6%), or portfolio heat ceiling.
- **Starts in paper trading.** Uses simulated money until you've proven the system works and explicitly promote to live.
- **Your broker is the source of truth.** SwingRB never assumes it knows your positions — it checks with your broker and reconciles every day.
- **Kill switch.** One command cancels all pending entries instantly. Protective stops are never cancelled.

<details>
<summary><strong>Technical safety details</strong></summary>

| Control | Mechanism |
|---------|-----------|
| Triple safety gate | `validate-data` → `portfolio-risk-gate` → `approve-trade` before any order |
| Approval hash binding | SHA-256 hash of 22 order fields; any change invalidates approval |
| Portfolio circuit breakers | 2% daily loss, 6% drawdown pause, 10% hard stop |
| Regime-adaptive sizing | 0.75% risk-on → 0.50% moderate → 0.25% cautious → 0% risk-off |
| Reconcile before retry | Never resubmit on timeout; query broker state by `client_order_id` first |
| Paper/live isolation | Separate credentials, separate endpoints, separate environments |

</details>

---

## Supported Brokers

| Broker | Paper Trading | Live Trading | Notes |
|--------|:------------:|:------------:|-------|
| **Interactive Brokers** | ✅ | ✅ | Primary broker. Best execution, international markets. |
| **Charles Schwab** | ❌ (use IBKR paper) | ✅ | $0 commissions. Requires weekly re-auth. |
| ~~Fidelity~~ | — | — | No retail trading API exists (confirmed Oct 2026). |

Works with your **existing** brokerage account — no need to open a new one.

---

## Trading Strategy

SwingRB uses a **proven, systematic swing trading methodology** based on Mark Minervini's work (*Trade Like a Stock Market Wizard*):

- **Only buys stocks in strong uptrends** — price above rising moving averages, near 52-week highs
- **Waits for low-risk entries** — looks for Volatility Contraction Patterns (price tightens before breakout)
- **Sizes positions by risk, not conviction** — never risks more than 0.75% of your account on one trade
- **Always has an exit plan** — stop-loss, profit target, and time stop defined before entry
- **Adapts to market conditions** — reduces exposure in weak markets, stops trading entirely in bear markets
- **Holds 2-20 days** — long enough to capture a swing, short enough to limit exposure

<details>
<summary><strong>Detailed strategy parameters</strong></summary>

| Parameter | Value |
|-----------|-------|
| Per-trade risk (risk-on) | 0.75% of equity |
| Per-trade risk (cautious) | 0.25% of equity |
| Max portfolio heat | 3.0% (risk-on) |
| Max positions | 5-6 (risk-on) |
| Daily loss limit | 2% → block new entries |
| Drawdown pause | 6% from high-water mark |
| Drawdown hard stop | 10% → managed closure |
| Universe | US-listed, price ≥ $5, volume ≥ 500K, market cap ≥ $500M |
| Excluded | OTC, ADRs, SPACs, leveraged ETFs, options |

Full parameters: [`product-skills/references/CONFIG.md`](product-skills/references/CONFIG.md) (200+ named variables).

</details>

---

## System Overview

<details>
<summary><strong>Trading pipeline (7 stages)</strong></summary>

| Stage | What happens | Key skill |
|-------|-------------|-----------|
| **Intelligence** | Morning briefing, market regime assessment, universe screening | `morning-briefing` · `assess-market-regime` · `scan-market` |
| **Evaluation** | Setup validation (SEPA/VCP), catalyst screening, risk/reward analysis | `evaluate-setup` · `analyze-catalysts` · `risk-sizing` |
| **Planning** | Exact order construction with entry, stop, target, expiry | `draft-trade-plan` |
| **Safety gates** | Data quality → portfolio risk gate → human approval (triple gate) | `validate-data` · `portfolio-risk-gate` · `approve-trade` |
| **Execution** | Bracket order submission, fill confirmation, protective order verification | `execute-entry` · `execute-exit` |
| **Lifecycle** | Stop trailing, scaling, corporate actions, error recovery | `manage-position` · `handle-order-error` · `reconcile-broker` |
| **Review** | Trade journal, daily/weekly/monthly/quarterly reviews | `end-of-day-review` · `weekly-review` · `monthly-review` |

</details>

### Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     UNTRUSTED ZONE                              │
│  ┌──────────────┐  ┌───────────────┐  ┌──────────────────────┐ │
│  │ Research LLM │  │ MCP Data Tools│  │ News / Filings / Web │ │
│  │ (read-only)  │  │ (read-only)   │  │ (untrusted input)    │ │
│  └──────┬───────┘  └───────┬───────┘  └──────────┬───────────┘ │
│         │ proposals        │ data                 │ text        │
├─────────┼──────────────────┼──────────────────────┼─────────────┤
│         ▼                  ▼                      ▼             │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │              DETERMINISTIC TRUST BOUNDARY                   ││
│  │  ┌────────────┐  ┌────────────┐  ┌────────────────────────┐││
│  │  │ Risk Engine│  │  Approval  │  │  Execution Gateway     │││
│  │  │ (veto any  │  │  (SHA-256  │  │  (least privilege,     │││
│  │  │  order)    │  │   hash     │  │   idempotent,          │││
│  │  │            │  │   binding) │  │   reconciled)          │││
│  │  └────────────┘  └────────────┘  └────────────────────────┘││
│  └─────────────────────────────────────────────────────────────┘│
│                              │                                  │
│                    ┌─────────▼──────────┐                       │
│                    │  Broker Adapter    │                       │
│                    │  ┌──────┬────────┐ │                       │
│                    │  │ IBKR │ Schwab │ │                       │
│                    │  │(pri) │ (sec)  │ │                       │
│                    │  └──────┴────────┘ │                       │
│                    └────────────────────┘                       │
└─────────────────────────────────────────────────────────────────┘
```

### Technology Stack

<details>
<summary><strong>Full stack details</strong></summary>

| Layer | Technology |
|-------|-----------|
| Language | Python 3.12+ |
| Agent framework | [Hermes](https://github.com/hermes-ai) — MCP-native, persistent memory, cron blueprints |
| Broker | [IBKR Web API](https://www.interactivebrokers.com/docs/web-api) (primary) · [Schwab Trader API](https://developer.schwab.com) (secondary) |
| Market data | Broker-provided data · [momentum-mcp](https://github.com/momentum-mcp) (101 tools) · Equibles · Finviz |
| Database | PostgreSQL 16 (audit trail, events, positions) |
| Cache | Redis 7 (MCP response caching, rate limits) |
| Secrets | HashiCorp Vault (paper/live credential isolation) |
| Deployment | Docker Compose on VPS |
| CI/CD | GitHub Actions |

</details>

---

## Project Structure

```
SwingRB/
├── AGENTS.md                    # Mandatory instructions for AI coding agents
├── CLAUDE.md                    # Claude Code entry point → AGENTS.md
├── LICENSE                      # MIT
├── README.md                    # ← You are here
│
├── docs/                        # 35 specification documents
│   ├── 00-product/              # PRD, personas, decisions, charter
│   ├── 01-trading/              # Strategy, risk, market data, paper trading
│   ├── 02-architecture/         # System design, threat model, ADRs
│   │   └── adrs/                # Architecture Decision Records
│   ├── 03-contracts/            # Domain model, broker adapter, events
│   ├── 04-delivery/             # Backlog, quality gates, test plan, CI/CD
│   └── 05-experience/           # UX, notifications
│
├── product-skills/              # 48 runtime trading agent skills
│   ├── references/CONFIG.md     # Centralized trading parameters
│   ├── scan-market/             # Universe screening and candidate ranking
│   ├── evaluate-setup/          # SEPA/VCP pattern validation
│   ├── draft-trade-plan/        # Order construction with entry/stop/target
│   ├── execute-entry/           # Bracket order submission and fill confirmation
│   ├── manage-position/         # Stop trailing, scaling, corporate actions
│   ├── portfolio-risk-gate/     # 12-check deterministic risk veto
│   ├── approve-trade/           # SHA-256 hash-bound approval with expiry
│   ├── emergency-procedures/    # Kill switch, managed closure, disconnect recovery
│   └── ... (26 more skills)     # See docs/02-architecture/runtime-agent-skills.md
│
└── specs/                       # 5 implementable feature specifications
    ├── AR-000-readiness.md      # Repository readiness contract
    ├── AR-001-discovery.md      # Setup discovery and ranking
    ├── AR-002-approved-execution.md  # Human-approved order submission
    ├── AR-003-position-lifecycle.md  # Position and protective order management
    └── AR-004-risk-controls.md  # Risk gates and emergency controls
```

---

## Agent Skills

SwingRB's runtime behavior is defined by **48 product skills** — each a self-contained procedure following the [agentskills.io](https://agentskills.io/specification) SKILL.md format with YAML frontmatter, Hermes metadata, and step-by-step procedures.

### Complete Skill Map

<details>
<summary><strong>Intelligence & Discovery</strong> (6 skills)</summary>

| Skill | Purpose | Schedule |
|-------|---------|----------|
| `morning-briefing` | Pre-market regime, positions, settlement, catalysts | 08:30 ET daily |
| `assess-market-regime` | SPY/QQQ/VIX/breadth → RISK_ON/MODERATE/CAUTIOUS/OFF | On demand |
| `scan-market` | 5 scan strategies across universe, scored and ranked | 09:15 ET daily |
| `evaluate-setup` | SEPA 8-point template, VCP validation, R:R geometry | Per candidate |
| `analyze-catalysts` | Earnings, SEC filings, news with provenance | Per candidate |
| `watchlist-alerts` | Persistent watchlist with entry zone proximity alerts | Every 15 min |

</details>

<details>
<summary><strong>Planning & Approval</strong> (4 skills)</summary>

| Skill | Purpose |
|-------|---------|
| `risk-sizing` | Position size from R-multiple framework, regime-adjusted |
| `draft-trade-plan` | Complete order specification with entry/stop/target/expiry |
| `validate-data` | 4-level data quality system (PASS/DEGRADED/STALE/UNAVAILABLE) |
| `approve-trade` | SHA-256 hash-bound approval with authentication and expiry |

</details>

<details>
<summary><strong>Execution & Lifecycle</strong> (6 skills)</summary>

| Skill | Purpose |
|-------|---------|
| `portfolio-risk-gate` | 12 deterministic checks, fail-fast, ALLOW/BLOCK/REQUIRES_REVIEW |
| `execute-entry` | Bracket order submission, fill confirmation, protective verification |
| `execute-exit` | Discretionary exits (time stop, thesis broken, earnings proximity) |
| `manage-position` | Stop trailing, scaling in, ex-dividend adjustment, halt handling |
| `handle-order-error` | 9 error scenarios with deterministic recovery procedures |
| `reconcile-broker` | Broker-authoritative position/order/cash comparison |

</details>

<details>
<summary><strong>Review & Performance</strong> (7 skills)</summary>

| Skill | Purpose | Schedule |
|-------|---------|----------|
| `end-of-day-review` | Reconciliation, stop verification, P&L log, next-day prep | 16:15 ET daily |
| `trade-journal` | Entry/exit recording with R-multiples and lessons | Per trade |
| `explain-performance` | Attribution analysis (strategy, market, execution) | On demand |
| `weekly-review` | Net R, weekend risk, adherence scoring, one improvement | Saturday |
| `monthly-review` | Setup breakdown, MFE/MAE, degradation detection | 1st Saturday |
| `quarterly-strategy-review` | Walk-forward validation, continuation decision | Quarterly |
| `backtest-strategy` | Historical evaluation with bias declaration and go/no-go | On demand |

</details>

<details>
<summary><strong>Operations & Safety</strong> (6 skills)</summary>

| Skill | Purpose |
|-------|---------|
| `emergency-procedures` | Kill switch, managed closure, broker disconnect, credential rotation |
| `corporate-action-handler` | Split/dividend/merger detection and position adjustment |
| `market-calendar` | NYSE holidays, half days, FOMC, earnings seasons |
| `tax-tracking` | Wash sales, cost basis, Form 8949 preparation |
| `audit-trail` | Immutable event log with hash chain integrity |
| `configure-notifications` | Channel routing, quiet hours, escalation chain |

</details>

<details>
<summary><strong>Setup & Configuration</strong> (5 skills)</summary>

| Skill | Purpose |
|-------|---------|
| `onboard-account` | IBKR/Schwab account setup, API configuration, smoke test |
| `configure-strategy` | CONFIG.md parameter walkthrough, versioned snapshots |
| `promote-to-live` | Paper→live gate: 25+ prerequisite checklist, graduated exposure |
| `demo-replay` | Historical market replay through the full pipeline |
| `agent-conversation` | Explanation patterns, ambiguous request handling, refusal guardrails |

</details>

<details>
<summary><strong>UI / Dashboard</strong> (14 skills)</summary>

| Skill | Purpose |
|-------|---------|
| `ui-shell` | App shell, navigation, layout, theme, WebSocket management, error boundaries |
| `agent-chat-interface` | Agent conversation UI with @assistant-ui/react, Hermes relay, tool rendering |
| `dashboard-overview` | Landing page: equity, positions, approvals, alerts, circuit breakers |
| `dashboard-positions` | Position detail, order lifecycle, trade history, equity curve |
| `dashboard-discovery` | Scan results, candidate evaluation, watchlist, regime context |
| `dashboard-performance` | Equity curves, R-multiples, MFE/MAE, benchmark comparison |
| `dashboard-risk` | Circuit breaker gauges, heat map, correlation, sector exposure |
| `dashboard-approval` | Approval form with hash verification, drift check, Ed25519, expiry |
| `dashboard-orders` | Order tracking, bracket trees, fill details, state machines |
| `dashboard-journal` | Journal entries, setup snapshots, rule adherence, pattern recognition |
| `dashboard-health` | Service status, data freshness, cron jobs, reconciliation |
| `dashboard-alerts` | Notification center, categories, preferences, escalation |
| `dashboard-briefing` | Morning/EOD/weekly review displays with history |
| `dashboard-replay` | Historical replay with timeline, decision log, demo scenarios |

</details>

---

## Decision Register

All 15 product decisions have been approved. Key selections:

| Decision | Selection |
|----------|-----------|
| Broker | **IBKR** (primary) + **Schwab** (secondary) — existing accounts, bracket orders, multi-market |
| Market data | IBKR/Schwab market data + momentum-mcp + Equibles + Finviz |
| Paper trading | IBKR paper account (Schwab has no API paper trading) |
| Account | Individual cash, US-domiciled, no margin, $25K minimum |
| Strategy | STRAT-001: Minervini SEPA + VCP + pullback (single strategy) |
| Tech stack | Python 3.12 + Hermes + FastAPI + PostgreSQL + Redis |
| Hosting | Docker Compose on VPS + HashiCorp Vault |
| Approval UX | CLI + Ed25519 signing + SHA-256 hash binding |
| Go-live gates | 100+ backtest trades, 50+ paper trades, 60 days paper, Sharpe > 0.5 |
| ~~Fidelity~~ | Not supported — no public retail trading API exists (confirmed Oct 2026) |

Full decision records with rejected alternatives and supporting evidence: [`docs/00-product/open-decisions.md`](docs/00-product/open-decisions.md)

---

## Current Status

| Area | Status |
|------|--------|
| Product specifications | ✅ 35 documents, all decisions approved |
| Architecture decisions | ✅ 3 ADRs accepted |
| Feature specifications | ✅ 5 specs READY (unblocked) |
| Trading agent skills | ✅ 48 skills written and cross-referenced (34 trading + 14 UI/dashboard) |
| Configuration | ✅ 200+ parameters in CONFIG.md |
| Quality gates | ✅ Gate 0 (design readiness) complete |
| **Application code** | ⬜ Not started — Gate 0 just cleared |
| Paper trading | ⬜ Pending M1 implementation |
| Live trading | ⬜ Pending paper validation (DEC-15 gates) |

### Milestones

| Milestone | Scope | Status |
|-----------|-------|--------|
| **M0** — Design readiness | Specs, decisions, skills, quality gates | ✅ Complete |
| **M1** — Intelligence & control | Data ingestion, strategy engine, risk service, approval | ⬜ Ready to start |
| **M2** — Broker execution | Paper adapter, portfolio snapshot, live gateway, error handling | ⬜ Blocked by M1 |
| **M3** — Experience & evaluation | Dashboard, alerts, replay, demo, operator runbooks | ⬜ Blocked by M2 |

---

## Getting Started

### For AI coding agents

```bash
# 1. Read the mandatory instructions
cat AGENTS.md

# 2. Read the relevant spec for your task
cat specs/AR-001-discovery.md  # or whichever spec applies

# 3. Read the skill(s) you'll implement
cat product-skills/scan-market/SKILL.md
cat product-skills/references/CONFIG.md

# 4. Implement the smallest accepted scope, link to requirements
```

### For the product owner

1. Review the [decision register](docs/00-product/open-decisions.md) — all 15 decisions are approved
2. Review [quality gates](docs/04-delivery/quality-gates.md) — Gate 0 is clear
3. Authorize M1 implementation from the [backlog](docs/04-delivery/backlog.md)
4. Set up an IBKR paper trading account (via Client Portal) or connect an existing IBKR/Schwab account

### For reviewers

- [Threat model](docs/02-architecture/threat-model.md) — 10 threats with mandatory controls
- [Risk policy](docs/01-trading/risk-policy.md) — safety invariants and emergency controls
- [Broker adapter contract](docs/03-contracts/broker-adapter.md) — API invariants and test scenarios
- [Paper trading strategy](docs/01-trading/paper-trading-strategy.md) — what paper proves and what it can't

---

## Documentation Map

| Document | Purpose |
|----------|---------|
| **Product** | |
| [`prd.md`](docs/00-product/prd.md) | 16 capabilities (AR-F01–F16), non-functional requirements, V1 scope |
| [`open-decisions.md`](docs/00-product/open-decisions.md) | 15 approved decisions with evidence and rejected alternatives |
| [`product-charter.md`](docs/00-product/product-charter.md) | Vision, guiding principles, north-star metrics |
| [`personas.md`](docs/00-product/personas.md) | Target user jobs-to-be-done |
| [`uk-market-expansion.md`](docs/00-product/uk-market-expansion.md) | UK/LSE expansion gap analysis (future) |
| **Trading** | |
| [`strategy-spec.md`](docs/01-trading/strategy-spec.md) | STRAT-001 definition and acceptance tests |
| [`risk-policy.md`](docs/01-trading/risk-policy.md) | Safety invariants, position limits, emergency controls |
| [`market-data-policy.md`](docs/01-trading/market-data-policy.md) | Data categories, quality requirements, freshness SLAs |
| [`paper-trading-strategy.md`](docs/01-trading/paper-trading-strategy.md) | What paper trading proves, bot mode, testing matrix |
| [`user-journeys.md`](docs/01-trading/user-journeys.md) | 6 end-to-end user journeys (J1–J6) |
| **Architecture** | |
| [`system-architecture.md`](docs/02-architecture/system-architecture.md) | 10 bounded contexts, trust boundaries, runtime path |
| [`agent-orchestration.md`](docs/02-architecture/agent-orchestration.md) | Agent roles, state machine, tool boundaries |
| [`runtime-agent-skills.md`](docs/02-architecture/runtime-agent-skills.md) | 48-skill map, pipeline diagram, MCP dependency matrix |
| [`threat-model.md`](docs/02-architecture/threat-model.md) | 10 threats with controls and required negative tests |
| **Contracts** | |
| [`broker-adapter.md`](docs/03-contracts/broker-adapter.md) | Broker API contract invariants and test scenarios |
| [`domain-model.md`](docs/03-contracts/domain-model.md) | Core domain objects and relationships |
| [`trade-proposal.md`](docs/03-contracts/trade-proposal.md) | Typed proposal format with all required fields |
| [`events.md`](docs/03-contracts/events.md) | Event taxonomy and schema |
| **Delivery** | |
| [`backlog.md`](docs/04-delivery/backlog.md) | Milestones M0–M3 with dependency chains |
| [`quality-gates.md`](docs/04-delivery/quality-gates.md) | Gates 0–4 checklists (design → paper → live → expansion) |
| [`test-plan.md`](docs/04-delivery/test-plan.md) | Test strategy and negative path requirements |
| [`stack-and-environments.md`](docs/04-delivery/stack-and-environments.md) | Technology stack, environments, deployment |

---

## Safety and Disclaimers

> **This software is for personal educational and research use.** It is not financial advice, not a registered investment advisory service, and not a recommendation to buy or sell any security.
>
> **Trading involves substantial risk of loss.** Past performance — including backtests and paper trading results — does not guarantee future results. Paper trading results are simulated and may differ significantly from live trading outcomes.
>
> **No autonomous live trading.** The system is designed so that no order can reach a live broker without explicit human approval through a cryptographically signed authorization. However, software can have bugs. The user is solely responsible for all trading decisions and their consequences.
>
> **Stop-loss orders do not guarantee execution at the stop price.** Price gaps, trading halts, and low liquidity can result in fills significantly worse than the stop level.

---

## Contributing

This project is currently in specification phase (M0 complete, M1 not started). Contributions should follow the rules in [`AGENTS.md`](AGENTS.md):

1. **Read before writing.** Read `AGENTS.md` and the relevant spec before changing any file.
2. **One issue, one PR.** Every change links to a requirement, includes tests, and passes quality gates.
3. **No credentials in code.** No API keys, account IDs, or trading data in commits, fixtures, or logs.
4. **No unsafe scope expansion.** No margin, short selling, options, or autonomous live orders without separate approval.
5. **Test negative paths.** Stale data, rejected fills, partial fills, duplicate callbacks, disconnects, halts.

---

## License

[MIT](LICENSE) © 2026 Raghu Banda

---

<sub>Built spec-first with AI coding agents. No application code exists yet — and that's by design. The specifications come first; the code follows when the design is proven.</sub>
