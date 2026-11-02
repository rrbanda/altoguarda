<p align="center">
  <h1 align="center">Altoguarda</h1>
  <p align="center">
    AI-powered swing trading assistant with human approval for every trade.
  </p>
</p>

<p align="center">
  <a href="#capabilities"><strong>Capabilities</strong></a> ·
  <a href="#how-it-works"><strong>How It Works</strong></a> ·
  <a href="#tech-stack"><strong>Tech Stack</strong></a> ·
  <a href="#getting-started"><strong>Get Started</strong></a> ·
  <a href="#safety-model"><strong>Safety</strong></a>
</p>

---

## What Is Altoguarda?

Altoguarda is a **personal AI trading assistant** for US equity swing trades (2–20 day holds). It scans the market, runs multi-perspective analysis through an AI investment committee, and presents you with conviction-rated trade proposals — but **no order reaches a broker without your explicit approval**.

The AI proposes. You decide. Deterministic code executes.

---

## Capabilities

### Discovery
Scans 20–25 stocks per run using live broker data (market movers, most active) and scores each candidate 0–100 with momentum-mcp tools. Real-time progress streaming shows each stock being analyzed one by one.

### Multi-Perspective Analysis
Deep-dive evaluation of individual stocks through a 6-phase pipeline: four independent analyst personas (Technical, Fundamental, Sentiment, News), a 2-round adversarial bull/bear debate, a 3-way risk panel, and a final 5-tier conviction rating from STRONG_BUY to SELL.

### Trade Proposals & Approval
Every trade proposal includes entry, stop-loss, target, position size, and a 12-check risk gate evaluation. Proposals require cryptographic human approval with drift detection — the AI cannot bypass this gate.

### Portfolio Management
Real-time position tracking with P&L, bracket order management, daily reconciliation against the broker, and automated protective stop monitoring.

### Risk Controls
Automatic circuit breakers: per-trade risk caps, portfolio heat limits, daily loss limits, drawdown pause and hard stop thresholds. All enforced server-side regardless of what the AI suggests.

### Learning Loop
Post-trade reflections generate lessons that feed back into future analyses. The system improves its recommendations by recalling what worked and what didn't.

### Agent Chat
Conversational interface where you can ask the AI to explain its reasoning, run ad-hoc analysis, or draft trade plans — all with full tool access to market data.

---

## How It Works

```
  Discovery              Analysis                   Execution
  ─────────              ────────                   ─────────
  Scan market    →    Deep-dive one stock    →    Trade proposal
  Score 20+ stocks    4 analysts + debate        Risk gate (12 checks)
  in parallel         3-way risk panel              ↓
       ↓              Conviction rating        Human approval
  Scored candidates        ↓                       ↓
  (click to analyze)  STRONG_BUY / BUY        Broker order
                       HOLD / SELL             (paper or live)
```

### Architecture

```
┌──────────────────────────────────────────────────┐
│               AI LAYER (proposals only)           │
│  Hermes Agent · momentum-mcp · Broker Data APIs  │
├──────────────────────────────────────────────────┤
│           DETERMINISTIC TRUST BOUNDARY            │
│  Risk Engine  ·  Approval Gate  ·  Execution GW  │
├──────────────────────────────────────────────────┤
│               BROKER ADAPTERS                     │
│            Alpaca (paper + live)                   │
└──────────────────────────────────────────────────┘
```

The AI operates above the trust boundary — it can propose trades and analyze data but never holds broker credentials or submits orders directly.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **App** | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| **Styling** | Tailwind CSS v4, Radix UI primitives, glassmorphism dark theme |
| **Charts** | TradingView Lightweight Charts v5, Recharts 3 |
| **Data** | PostgreSQL 16 (Drizzle ORM), Redis 7 |
| **Agent** | Hermes (OpenAI-compatible streaming), 48 product skills |
| **Market Data** | momentum-mcp (TradingView analysis, fundamentals, technicals) |
| **Broker** | Alpaca Trading API (paper + live) |
| **Infra** | Podman / Docker Compose, OpenShift (production) |

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm
- Podman or Docker (for PostgreSQL and Redis)
- Alpaca paper trading account ([free signup](https://app.alpaca.markets/))

### Quick Start

```bash
# Clone and install
git clone https://github.com/rrbanda/Altoguarda.git
cd Altoguarda/web
npm install

# Start infrastructure (PostgreSQL + Redis)
cd .. && podman compose up -d    # or: docker compose up -d

# Configure environment
cd web && cp ../.env.example .env.local
# Edit .env.local with your Alpaca keys and session secret

# Run database migration
npx drizzle-kit push

# Start dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and log in with your passphrase.

> **Default dev passphrase:** `altoguarda`

---

## Safety Model

Altoguarda treats your capital as at risk:

- **Human approval required** — every live trade needs cryptographic authorization
- **Every position has a stop-loss** — verified at the broker, checked daily
- **Risk limits enforced server-side** — AI suggestions cannot override circuit breakers
- **Paper trading by default** — live mode requires explicit promotion gates
- **Reconcile before retry** — never resubmits on timeout; checks broker state first
- **Kill switch** — one click cancels all pending entries (protective stops preserved)

---

## Documentation

Detailed specifications live in [`docs/`](docs/):

- **Product** — PRD, feature specs, open decisions
- **Trading** — Strategy (SEPA/VCP), risk policy, market data policy
- **Architecture** — System design, threat model, ADRs
- **Delivery** — Backlog, quality gates, test plan

Agent behavior is defined by **48 product skills** in [`product-skills/`](product-skills/) following the [agentskills.io](https://agentskills.io/specification) format.

---

## Status

| Area | Status |
|------|--------|
| Web dashboard | ✅ Built — 17 pages, 29 API routes |
| Discovery scanning | ✅ Built — per-stock sequential analysis with live streaming |
| Multi-perspective analysis | ✅ Built — 6-phase pipeline with real-time progress |
| Risk engine & approval gate | ✅ Built — 12-check deterministic risk gate |
| Paper trading | 🔄 Ready for validation |
| Live trading | ⬜ Pending paper validation + promotion gates |

---

## Disclaimers

> **Personal educational and research use only.** Not financial advice, not a registered investment advisory service, not a recommendation to buy or sell any security. Trading involves substantial risk of loss. The user is solely responsible for all trading decisions.
>
> Stop-loss orders do not guarantee execution at the stop price. Software can have bugs. Paper trading results may differ significantly from live outcomes.

---

## License

[MIT](LICENSE) © 2026 Raghu Banda
