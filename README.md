<p align="center">
  <h1 align="center">Altoguarda</h1>
  <p align="center">
    AI-assisted swing trading with human approval for every trade.<br>
    Scans the market, finds setups, manages risk — you stay in control.
  </p>
</p>

<p align="center">
  <a href="#features"><strong>Features</strong></a> ·
  <a href="#screenshots"><strong>Screenshots</strong></a> ·
  <a href="#getting-started"><strong>Getting Started</strong></a> ·
  <a href="#architecture"><strong>Architecture</strong></a> ·
  <a href="#trading-strategy"><strong>Strategy</strong></a> ·
  <a href="#safety"><strong>Safety</strong></a>
</p>

---

## What Is Altoguarda?

Altoguarda is an **AI-assisted swing trading system** for US equities. It scans thousands of stocks, identifies high-probability setups using proven technical criteria, calculates risk-appropriate position sizes, and presents you with a clear trade proposal — but **nothing happens without your explicit approval**.

The AI proposes. You approve. Deterministic code executes.

---

## Features

### Trading Dashboard (17 pages, 29 API routes)

| Page | What It Does |
|------|-------------|
| **Overview** | Equity card, P&L, market regime gauge, tabbed panels (positions / pending / alerts / circuit breakers) |
| **Positions** | Open positions with entry/stop/target, P&L, progress bars, managed-by badges |
| **Orders** | Full order lifecycle with state machine, bracket trees, fill details |
| **Proposals** | Trade proposals with one-click approve/reject, toast notifications, risk gate results |
| **Approvals** | Pending approval queue with hash verification and drift detection |
| **Performance** | Equity curve chart, R-distribution histogram, monthly returns heatmap, trade stats |
| **Risk** | Circuit breaker gauges (daily loss, drawdown, heat, position count), gradient progress bars |
| **Discover** | Market scanning results, candidate evaluation, regime context |
| **Watchlist** | Persistent watchlist with price alerts and entry zone proximity |
| **Alerts** | Notification center with categories, acknowledge actions, deduplication |
| **Journal** | Trade journal with R-multiples, lessons learned, setup snapshots |
| **Chat** | AI agent conversation interface with tool rendering |
| **Briefings** | Morning/EOD/weekly review displays |
| **Health** | Service status, data freshness indicators, reconciliation status |
| **Replay** | Historical market replay with timeline and decision log |
| **Settings** | Strategy config, trading mode (paper/live), kill switch |
| **Login** | Passphrase auth with animated glassmorphism UI |

### UI / UX

- **Glassmorphism dark theme** — true-black background, backdrop-blur panels, indigo accent glow
- **Dot grid background** with radial gradient fade
- **Radix UI primitives** — Tooltip, Dialog, DropdownMenu, Progress, Tabs, Switch (all wrapped and themed)
- **Trading charts** — TradingView candlestick charts (Lightweight Charts v5), equity curve, R-distribution histogram, monthly returns heatmap (Recharts)
- **Command palette** — `⌘K` fuzzy search across all pages and actions (cmdk)
- **Toast notifications** — rich colored toasts on approve/reject actions (sonner)
- **Animations** — shimmer skeletons, fade-up page transitions, stagger-children entrance, count-up numbers, floating login orbs
- **Auto-hiding scrollbars** — appear on hover, invisible otherwise (Webkit + Firefox)
- **Responsive** — sidebar collapses, mobile-aware layouts

### Backend Services

| Service | What It Does |
|---------|-------------|
| **Auth** | Bcrypt passphrase login, 24h sessions, session cleanup |
| **Broker Adapters** | Alpaca (paper + live) and IBKR (Client Portal Gateway) with rate limiter and ConID resolver |
| **Risk Engine** | Portfolio heat, drawdown, concentration, 12-check deterministic risk gate |
| **Order Service** | State machine (PENDING → SUBMITTED → FILLED/REJECTED), WAL for crash recovery, bracket orders |
| **Proposal Service** | CRUD, risk gate evaluation, SHA-256 approval hash binding, drift detection |
| **Reconciliation** | Startup + periodic + EOD broker-authoritative position/order/cash reconciliation |
| **Quote Service** | Real-time quotes with Redis cache, SSE streaming, batch API |
| **Regime Classifier** | SPY/QQQ/VIX/breadth → RISK_ON / MODERATE / CAUTIOUS / RISK_OFF |
| **Alert Service** | Event-driven creation, deduplication, cooldowns |
| **Health Service** | Service checks, data freshness SLAs, cron status |
| **Performance Service** | Stats computation, trade results, R-multiple tracking |
| **Journal Service** | CRUD with tagging, search, trade linking |
| **Background Jobs** | Scheduled reconciliation, alert evaluation, session cleanup |
| **Audit Service** | Immutable event log with hash chain integrity |
| **Trading Gate** | Mode enforcement (PAPER/LIVE/DISABLED), kill switch |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | [Next.js 16.4.3](https://nextjs.org/) (App Router, Turbopack) |
| **Language** | TypeScript, React 19.3 |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) with CSS custom properties |
| **UI Primitives** | [Radix UI](https://www.radix-ui.com/) (Tooltip, Dialog, DropdownMenu, Progress, Tabs, Switch) |
| **Charts** | [Lightweight Charts v5](https://tradingview.github.io/lightweight-charts/) (candlesticks) · [Recharts 3](https://recharts.org/) (equity curve, histograms, sparklines) |
| **Animations** | [Framer Motion 14](https://www.framer.com/motion/) · CSS keyframes |
| **Command Palette** | [cmdk](https://cmdk.paco.me/) |
| **Notifications** | [sonner](https://sonner.emilkowal.dev/) |
| **Data Fetching** | [SWR 2](https://swr.vercel.app/) with auto-refresh |
| **Database** | PostgreSQL 16 ([Drizzle ORM](https://orm.drizzle.team/)) |
| **Cache** | Redis 7 (quotes, rate limits, MCP responses) |
| **Auth** | bcryptjs + server-side sessions |
| **Broker APIs** | [Alpaca Trading API](https://docs.alpaca.markets/) · [IBKR Web API](https://www.interactivebrokers.com/campus/ibkr-api-page/cpapi-v1/) |
| **Infrastructure** | Podman/Docker Compose |

---

## Getting Started

### Prerequisites

- **Node.js 20+** and **npm**
- **Podman** or **Docker** (for PostgreSQL and Redis)
- **Alpaca account** (free paper trading) — [sign up here](https://app.alpaca.markets/)

### 1. Clone and install

```bash
git clone https://github.com/rrbanda/Altoguarda.git
cd Altoguarda/web
npm install
```

### 2. Start infrastructure

```bash
# From the repo root
podman compose up -d    # or: docker compose up -d
```

This starts PostgreSQL 16 and Redis 7 locally.

### 3. Configure environment

```bash
# Copy the template
cp ../.env.example .env.local

# Edit .env.local and fill in:
#   - ALPACA_KEY_ID and ALPACA_SECRET_KEY (from your Alpaca dashboard)
#   - SESSION_SECRET (generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
#   - AUTH_PASSPHRASE_HASH (generate: node -e "require('bcryptjs').hash('your-passphrase',12).then(console.log)")
```

### 4. Run the database migration

```bash
npx drizzle-kit push
```

### 5. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and log in with your passphrase.

> **Default dev passphrase:** `altoguarda` (works without setting `AUTH_PASSPHRASE_HASH`)

---

## Project Structure

```
Altoguarda/
├── AGENTS.md                         # Mandatory rules for AI coding agents
├── CLAUDE.md                         # Claude Code entry point
├── compose.yml                       # PostgreSQL + Redis (Podman/Docker)
├── .env.example                      # Environment template (no secrets)
│
├── web/                              # Next.js application (138 source files)
│   ├── src/
│   │   ├── app/
│   │   │   ├── (dashboard)/          # 16 dashboard pages + layout
│   │   │   ├── api/                  # 29 API route handlers
│   │   │   ├── login/                # Auth page
│   │   │   ├── layout.tsx            # Root layout (TooltipProvider, Toaster)
│   │   │   └── globals.css           # Design system (glassmorphism, animations)
│   │   ├── components/
│   │   │   ├── ui/                   # 11 reusable primitives (Card, Dialog, PriceChart…)
│   │   │   ├── shell/                # Header, Sidebar, CommandPalette, ModeBadge, HealthDot
│   │   │   ├── overview/             # EquityCard, PnlCard, RegimeCard, AlertFeed…
│   │   │   ├── performance/          # EquityCurve, RDistribution, MonthlyReturns
│   │   │   └── chat/                 # ChatThread, AgentToolkit, Markdown
│   │   ├── lib/
│   │   │   ├── broker/               # Alpaca + IBKR adapters, rate limiter, ConID resolver
│   │   │   ├── services/             # 16 backend services (risk, orders, proposals…)
│   │   │   └── hooks/                # 12 SWR data hooks
│   │   ├── db/                       # Drizzle schema (12 tables)
│   │   ├── mocks/                    # Development mock data
│   │   ├── providers/                # Auth, Theme, TradingMode context
│   │   └── types/                    # Shared TypeScript types
│   ├── drizzle.config.ts
│   ├── package.json
│   └── tsconfig.json
│
├── docs/                             # 43 specification documents
│   ├── 00-product/                   # PRD, personas, decisions, charter
│   ├── 01-trading/                   # Strategy, risk, paper trading
│   ├── 02-architecture/              # System design, ADRs, threat model
│   ├── 03-contracts/                 # Domain model, broker adapter, events
│   ├── 04-delivery/                  # Backlog, quality gates, test plan
│   └── 05-experience/               # UX spec, notifications
│
├── product-skills/                   # 48 runtime agent skill definitions
│   ├── references/CONFIG.md          # 200+ trading parameters
│   ├── scan-market/                  # Universe screening
│   ├── execute-entry/                # Order submission
│   ├── portfolio-risk-gate/          # 12-check risk veto
│   ├── approve-trade/                # SHA-256 approval binding
│   └── …                            # 43 more skills
│
└── specs/                            # 5 feature specifications
    ├── AR-001-discovery.md           # Setup discovery and ranking
    ├── AR-002-approved-execution.md  # Human-approved order submission
    ├── AR-003-position-lifecycle.md  # Position management
    └── AR-004-risk-controls.md       # Risk gates and emergencies
```

---

## Architecture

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
│                    │  │Alpaca│  IBKR  │ │                       │
│                    │  │(paper│  (alt)  │ │                       │
│                    │  │+live)│        │ │                       │
│                    │  └──────┴────────┘ │                       │
│                    └────────────────────┘                       │
└─────────────────────────────────────────────────────────────────┘
```

### Key Design Principles

1. **No direct LLM trading authority** — the AI proposes; deterministic code with human approval executes
2. **Triple safety gate** — `validate-data` → `portfolio-risk-gate` → `approve-trade` before any order
3. **Broker is source of truth** — positions reconciled against broker, never assumed
4. **Fail closed** — uncertain data, missing stops, or exceeded limits → block, don't guess
5. **Paper by default** — `TRADING_MODE=PAPER` is the server-enforced default; live requires promotion gates

---

## Trading Strategy

Altoguarda implements **STRAT-001** — a systematic swing trading methodology based on Mark Minervini's SEPA criteria and Volatility Contraction Patterns (VCP):

| Parameter | Value |
|-----------|-------|
| Per-trade risk (risk-on) | 0.75% of equity |
| Per-trade risk (cautious) | 0.25% of equity |
| Max portfolio heat | 3.0% |
| Max positions | 5–6 |
| Daily loss limit | 2% → block new entries |
| Drawdown pause | 6% from high-water mark |
| Drawdown hard stop | 10% → managed closure |
| Hold period | 2–20 days |
| Universe | US-listed, price ≥ $5, volume ≥ 500K, market cap ≥ $500M |

Full parameters: [`product-skills/common/references/CONFIG.md`](product-skills/common/references/CONFIG.md) (200+ named variables)

---

## Safety

Altoguarda treats your capital as at risk:

- **You approve every live trade** — cryptographic authorization required
- **Every position has a stop-loss** — verified at the broker, checked daily
- **Risk limits enforced automatically** — even approved trades are blocked if they breach limits
- **Starts in paper trading** — simulated money until promotion gates are passed
- **Reconcile before retry** — never resubmit on timeout; check broker state first
- **Kill switch** — one click cancels all pending entries (protective stops are never cancelled)

---

## Supported Brokers

| Broker | Paper | Live | Notes |
|--------|:-----:|:----:|-------|
| **Alpaca** | ✅ | ✅ | Recommended. Free paper trading, no gateway needed. |
| **Interactive Brokers** | ✅ | ✅ | Requires Client Portal Gateway running locally. |
| ~~Fidelity~~ | — | — | No retail trading API (confirmed Oct 2026). |

---

## Agent Skills

Altoguarda's runtime behavior is defined by **48 product skills** — self-contained procedure documents following the [agentskills.io](https://agentskills.io/specification) SKILL.md format.

<details>
<summary><strong>View all 48 skills grouped by category</strong></summary>

**Intelligence & Discovery** (6): `morning-briefing` · `assess-market-regime` · `scan-market` · `evaluate-setup` · `analyze-catalysts` · `watchlist-alerts`

**Planning & Approval** (4): `risk-sizing` · `draft-trade-plan` · `validate-data` · `approve-trade`

**Execution & Lifecycle** (6): `portfolio-risk-gate` · `execute-entry` · `execute-exit` · `manage-position` · `handle-order-error` · `reconcile-broker`

**Review & Performance** (7): `end-of-day-review` · `trade-journal` · `explain-performance` · `weekly-review` · `monthly-review` · `quarterly-strategy-review` · `backtest-strategy`

**Operations & Safety** (6): `emergency-procedures` · `corporate-action-handler` · `market-calendar` · `tax-tracking` · `audit-trail` · `configure-notifications`

**Setup & Configuration** (5): `onboard-account` · `configure-strategy` · `promote-to-live` · `demo-replay` · `agent-conversation`

**UI / Dashboard** (14): `ui-shell` · `agent-chat-interface` · `dashboard-overview` · `dashboard-positions` · `dashboard-discovery` · `dashboard-performance` · `dashboard-risk` · `dashboard-approval` · `dashboard-orders` · `dashboard-journal` · `dashboard-health` · `dashboard-alerts` · `dashboard-briefing` · `dashboard-replay`

</details>

---

## Documentation

| Area | Documents |
|------|-----------|
| **Product** | [PRD](docs/00-product/prd.md) · [Decisions](docs/00-product/open-decisions.md) · [Charter](docs/00-product/product-charter.md) · [Personas](docs/00-product/personas.md) |
| **Trading** | [Strategy](docs/01-trading/strategy-spec.md) · [Risk Policy](docs/01-trading/risk-policy.md) · [Market Data](docs/01-trading/market-data-policy.md) · [Paper Trading](docs/01-trading/paper-trading-strategy.md) · [User Journeys](docs/01-trading/user-journeys.md) |
| **Architecture** | [System](docs/02-architecture/system-architecture.md) · [Agent Orchestration](docs/02-architecture/agent-orchestration.md) · [Runtime Skills](docs/02-architecture/runtime-agent-skills.md) · [Threat Model](docs/02-architecture/threat-model.md) · [ADRs](docs/02-architecture/adrs/) |
| **Contracts** | [Broker Adapter](docs/03-contracts/broker-adapter.md) · [Domain Model](docs/03-contracts/domain-model.md) · [Trade Proposal](docs/03-contracts/trade-proposal.md) · [Events](docs/03-contracts/events.md) |
| **Delivery** | [Backlog](docs/04-delivery/backlog.md) · [Quality Gates](docs/04-delivery/quality-gates.md) · [Test Plan](docs/04-delivery/test-plan.md) · [Stack](docs/04-delivery/stack-and-environments.md) |
| **Experience** | [UX Spec](docs/05-experience/ux-spec.md) · [Notifications](docs/05-experience/notifications.md) |

---

## Current Status

| Area | Status |
|------|--------|
| Product specifications | ✅ 43 documents, all decisions approved |
| Architecture decisions | ✅ 4 ADRs accepted |
| Feature specifications | ✅ 5 specs READY |
| Trading agent skills | ✅ 48 skills written (34 trading + 14 dashboard) |
| Configuration | ✅ 200+ parameters in CONFIG.md |
| **Web application** | ✅ **Built** — 17 pages, 29 API routes, 138 source files |
| **Backend services** | ✅ **Built** — 16 services, dual broker adapter, risk engine |
| **UI/UX** | ✅ **Built** — glassmorphism theme, trading charts, command palette |
| Paper trading | 🔄 Ready for Alpaca paper account connection |
| Live trading | ⬜ Pending paper validation and promotion gates |

---

## Contributing

Follow the rules in [`AGENTS.md`](AGENTS.md):

1. **Read before writing.** Read `AGENTS.md` and the relevant spec before changing any file.
2. **One issue, one PR.** Link requirements, include tests, pass quality gates.
3. **No credentials in code.** No API keys, account IDs, or trading data in commits.
4. **No unsafe scope expansion.** No margin, short selling, options, or autonomous live orders.
5. **Test negative paths.** Stale data, rejected fills, partial fills, disconnects, halts.

---

## Disclaimers

> **This software is for personal educational and research use.** It is not financial advice, not a registered investment advisory service, and not a recommendation to buy or sell any security.
>
> **Trading involves substantial risk of loss.** Past performance does not guarantee future results. Paper trading results are simulated and may differ significantly from live outcomes.
>
> **No autonomous live trading.** No order can reach a live broker without explicit human approval. However, software can have bugs. The user is solely responsible for all trading decisions.
>
> **Stop-loss orders do not guarantee execution at the stop price.** Price gaps, halts, and low liquidity can result in fills worse than the stop level.

---

## License

[MIT](LICENSE) © 2026 Raghu Banda
