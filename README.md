<p align="center">
  <h1 align="center">Altoguarda</h1>
  <p align="center">
    AI-assisted swing trading with human approval for every order.
  </p>
</p>

<p align="center">
  <a href="#what-is-altoguarda"><strong>Product</strong></a> ·
  <a href="#discover-ar-f02"><strong>Discover</strong></a> ·
  <a href="#how-it-works"><strong>How it works</strong></a> ·
  <a href="#getting-started"><strong>Get started</strong></a> ·
  <a href="#safety-model"><strong>Safety</strong></a> ·
  <a href="#documentation"><strong>Docs</strong></a>
</p>

---

## What is Altoguarda?

Altoguarda is a **personal AI trading assistant** for US equity swing trades (about 2–20 day holds). It finds and tracks setups, explains them, drafts plans, and opens trade proposals — but **no order reaches a broker without your explicit approval**.

The AI proposes. You decide. Deterministic code sizes risk and executes.

---

## Discover (AR-F02)

**Purpose:** cut manual screening. Discover maintains a living pipeline of swing candidates — not a one-shot ranked list.

| Column | Meaning |
|--------|---------|
| **Qualified** | Valid SEPA uptrend structure worth tracking |
| **On Deck** | Setup forming near a pivot |
| **Actionable** | Near entry with a plan — ready to hand off |

**How you use it:** open Discover → read the briefing → refresh the pipeline when you want a fresh scan → open a card for chart + explanation + trade plan → promote / demote / reject → hand Actionable names into proposals (risk gate → your approval).

**What it helps with:** fewer false positives (price/volume floors), tracking setups over days, clear “why this name,” and a clean path into human-approved execution.

Full trader + engineering guide: [`docs/00-product/feature-discovery.md`](docs/00-product/feature-discovery.md).  
Demo script (Tell · Show · Tell): [`docs/00-product/feature-discovery-tell-show-tell.md`](docs/00-product/feature-discovery-tell-show-tell.md).

---

## Other capabilities

| Area | What it does |
|------|----------------|
| **Analysis** | Multi-perspective deep dive (analysts, debate, risk panel, conviction) — [definition](docs/00-product/feature-analysis.md) · [tell-show-tell](docs/00-product/feature-analysis-tell-show-tell.md) |
| **Proposals & approval** | Entry / stop / target / size + 12-check risk gate; cryptographic human approval |
| **Portfolio** | Positions, P&L, brackets, reconcile, protective stops |
| **Risk** | Server-side caps, heat, daily loss, drawdown pause — AI cannot override |
| **Reflections** | Post-trade reflection engine — thesis validation, R-multiple tracking, setup performance analytics, lesson library (does **not** auto-tune risk caps) |
| **Agent chat** | Ask for explanations, ad-hoc analysis, draft plans |

---

## How it works

```
  Discover pipeline          Plan & propose              Execute
  ─────────────────          ──────────────              ───────
  Universe + SEPA      →   Detail + trade plan    →   Risk gate
  Quality floors             Briefing / promote         Human approval
  Qualified / On Deck /           ↓                        ↓
  Actionable board          Trade proposal           Broker order
                                                     (paper or live)
```

```
┌──────────────────────────────────────────────────┐
│            AI LAYER (propose & explain only)      │
│         Hermes agent · product skills             │
├──────────────────────────────────────────────────┤
│         DETERMINISTIC TRUST BOUNDARY              │
│    Risk engine · Approval gate · Execution GW     │
├──────────────────────────────────────────────────┤
│              BROKER ADAPTERS                      │
│           Alpaca (paper + live)                   │
└──────────────────────────────────────────────────┘
```

The AI never holds live order credentials or submits orders directly.

---

## Tech stack

| Layer | Technology |
|-------|------------|
| App | Next.js (App Router), React, TypeScript |
| UI | Tailwind CSS, Radix UI |
| Charts | Recharts |
| Data | PostgreSQL (Drizzle), Redis |
| Agent | Hermes + product skills |
| Broker | Alpaca (paper + live) |
| Infra | Podman / Docker Compose, OpenShift |

---

## Getting started

**Prerequisites:** Node.js 20+, npm, Podman or Docker, [Alpaca paper account](https://app.alpaca.markets/).

```bash
git clone https://github.com/rrbanda/Altoguarda.git
cd Altoguarda/web && npm install
cd .. && podman compose up -d    # or: docker compose up -d
cd web && cp ../.env.example .env.local
# Edit .env.local — Alpaca keys + session secret
npx drizzle-kit push
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Default dev passphrase: `altoguarda`.

**Paper OpenShift Discover ops** (cluster access required):  
`./deploy/openshift/paper-rollout-discover.sh` · `./deploy/openshift/paper-verify-discover.sh`

---

## Safety model

- Human approval for every live trade  
- Stop-loss expected on every position (broker-verified; stops do not guarantee fill price)  
- Risk limits enforced server-side  
- Paper by default; live needs explicit promotion gates  
- Reconcile before retry — never blind resubmit on timeout  
- Kill switch cancels pending entries (protective stops preserved)

Agents follow [`AGENTS.md`](AGENTS.md).

---

## Documentation

| Start here | Link |
|------------|------|
| **Discover** (purpose, how to use, lifecycle) | [`docs/00-product/feature-discovery.md`](docs/00-product/feature-discovery.md) |
| Doc index | [`docs/README.md`](docs/README.md) |
| PRD / decisions | [`docs/00-product/`](docs/00-product/) |
| Strategy & risk | [`docs/01-trading/`](docs/01-trading/) |
| Architecture & ADRs | [`docs/02-architecture/`](docs/02-architecture/) |
| Specs (AR-*) | [`specs/`](specs/) |
| Product skills | [`product-skills/`](product-skills/) |

---

## Status

| Area | Status |
|------|--------|
| Discover (AR-F02, phases A–E) | ✅ Implemented — paper-first ops |
| Analysis / proposals / risk gate | ✅ Implemented |
| Reflections & learning loop | ✅ Implemented |
| Web dashboard | ✅ Implemented |
| Performance & chart analytics | ✅ Implemented |
| Paper trading | 🔄 Validation in progress |
| Live trading | ⬜ After paper validation + promotion gates |
| Auto-tune of risk/strategy | ❌ Out of scope (AGENTS.md) |

---

## Disclaimers

> **Personal educational and research use only.** Not financial advice, not a registered investment advisory service, not a recommendation to buy or sell any security. Trading involves substantial risk of loss. You are solely responsible for all trading decisions.
>
> Stop-loss orders do not guarantee execution at the stop price. Software can have bugs. Paper results may differ from live outcomes.

---

## License

[MIT](LICENSE) © 2026 Raghu Banda
