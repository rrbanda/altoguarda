---
name: dashboard-discovery
description: >
  Discover pipeline UI: market context, Refresh Pipeline scan progress, and a
  three-column board (Qualified → On Deck → Actionable). Web owns deterministic
  SEPA/scoring; agent enrichment uses evaluate-candidate. Separate from the
  Alerts Watchlist tab (/watchlist), which tracks buy-point proximity alerts.
version: 2.0.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Discovery, Pipeline, SEPA, Swing-Trading]
    related_skills: [evaluate-candidate, assess-market-regime, evaluate-setup, draft-trade-plan, analyze-catalysts]
---

# Dashboard — Discover Pipeline

**Opportunities, not trade authorizations.** Every candidate can be rejected.
Never imply a setup guarantees a fill or profit. Live orders only through the
deterministic approval gateway.

## Ownership (do not confuse)

| Surface | Route / data | Purpose |
|---------|--------------|---------|
| **Discover** | `/discover` · `discover_candidates` | SEPA pipeline: Qualified → On Deck → Actionable |
| **Watchlist tab** | `/watchlist` · watchlist table | Trader-curated buy-point alerts (separate feature) |

Discover’s first column is labeled **Qualified** (internal stage may still be `WATCHLIST`).

## Layout

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  Bar["Market context<br/>regime · SPY · QQQ · VIX · breadth"]
  Refresh["Refresh and pipeline counts"]
  Live["Scan progress while a refresh runs"]
  subgraph board["Pipeline"]
    direction LR
    Q["Qualified<br/>SEPA passers"]
    D["On Deck<br/>setup forming"]
    A["Actionable<br/>near entry, plan ready"]
  end
  Detail["Detail<br/>chart, SEPA, explanation, plan, risk"]
  Bar ==> Refresh ==> Live ==> board
  Q -.-> Detail
  D -.-> Detail
  A -.-> Detail
  class Bar,Refresh you
  class Live,Q,D web
  class A go
  class Detail ask
  style board fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#064E3B
```

## Section 1 — Market context

- Regime badge (RISK_ON / MODERATE / CAUTIOUS / OFF)
- SPY / QQQ session change, VIX (or stress proxy), breadth above 200 MA
- Prefer broker tape for index %; agent regime is optional refinement
- RISK_OFF / OFF → no new pipeline promotions toward execution

## Section 2 — Refresh Pipeline

- Button triggers web `POST /api/discover/scan` (deterministic orchestrator).
- Agent does **not** bulk-score the universe here.
- Live progress: phase (universe → bars → SEPA → enrichment), symbol chips, %.
- On complete: candidates persist in Qualified; panel can dismiss with a summary.

## Section 3 — Three columns

### Qualified
- Entry: SEPA ≥5/8 and base score gate from web scoring-engine
- Card: symbol, score, SEPA n/8, setup tag, distance to pivot, volume, short explanation
- Actions: Promote → On Deck, Reject, open detail / Deep Analysis

### On Deck
- Entry: setup forming (near pivot), preliminary plan preferred
- Actions: Promote → Actionable, Demote, edit plan, Reject

### Actionable
- Entry: near entry, complete plan, no blocking catalyst
- Actions: hand off to trade planning / proposal flow, Demote, alert, Reject

## Section 4 — Detail panel

1. Header: symbol, score, SEPA, stage, days tracked  
2. Chart with MAs + pivot / plan lines  
3. Agent or deterministic `explanation`  
4. SEPA 8-point checklist from stored `sepa_details`  
5. Trade plan (entry / stop / target / R:R / size)  
6. Catalysts: earnings days, recent headlines, upcoming ex-div  
7. Risk note / stage history  

Cards show a 20-day price sparkline with pivot overlay when `price_history` is present.

## Auto-promote

On each web scan completion, Qualified names within **10% of pivot** move to On Deck automatically (deterministic) and receive a draft trade plan. The suggestions banner lists remaining **10–15%** names for manual promote.

## Section 5 — Agent jobs on this page

| Job | Skill | When |
|-----|--------|------|
| Candidate enrichment | `evaluate-candidate` | During web scan, per SEPA-qualified symbol |
| Regime (optional) | `assess-market-regime` | Not required for strip if broker tape present |
| Deep analysis | `multi-perspective-analysis` | On demand from detail |
| Draft plan | `draft-trade-plan` | On promote / trader request |

## Verification

- Board reads `GET /api/discover/candidates` (pipeline), not disposable scan_results lists alone
- Refresh does not wipe Qualified after completion
- Empty On Deck / Actionable after a fresh scan is expected until promote
- Reject / promote update stage without leaving the page
- Watchlist tab is never treated as Discover Qualified
