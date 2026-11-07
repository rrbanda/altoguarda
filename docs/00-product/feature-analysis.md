# Altoguarda — Analysis (Multi-Perspective Evaluation)

**Status:** PAPER ACCEPTED (AN-P*) · UI = Decision Brief redesign (OD-AN-01…05 approved 2026-11-03)  
**Date:** 2026-11-03  
**PRD IDs:** AR-F03 (Strategy evaluation), AR-F05 (Opportunity ranking / conviction)  
**Related:** AR-F02 Discover · AR-F06 Trade proposal · AR-F07 Risk gateway · AR-F08 Human approval  
**Skills:** `multi-perspective-analysis` (primary), `evaluate-setup`, `draft-trade-plan`, `risk-sizing`, `analyze-catalysts`, `assess-market-regime`  
**Decision Refs:** DEC-05 (SEPA/VCP), DEC-06 (risk caps) · **ADRs:** ADR-0001 (no LLM order authority)  
**Research basis:** [TradingAgents](https://arxiv.org/abs/2412.20138) (multi-persona analysts → debate → trader → risk) — **adapted** so the human trader is the portfolio manager; the LLM never approves or submits orders.  
**Clone study (patterns only, not vendored):** [`feature-analysis-tradingagents-research.md`](feature-analysis-tradingagents-research.md)

**Demo walkthrough:** [`feature-analysis-tell-show-tell.md`](feature-analysis-tell-show-tell.md)  
**UI ← backend map:** [`feature-analysis-ui-lifecycle.md`](feature-analysis-ui-lifecycle.md)  
**Target UI/UX + journeys:** [`feature-analysis-ux-journey.md`](feature-analysis-ux-journey.md) (current page is a prototype — vision doc is the bar)

---

## Purpose

Analysis is the **deep-dive “should I trade this?” gate** for one symbol at a time.

Where **Discover** narrows the universe into a living pipeline, **Analysis** puts a single name under a structured AI investment committee: four analyst lenses, bull/bear debate, research synthesis, three-way risk debate, and a position-aware conviction rating (10 verdicts across 3 categories).

**What it helps with**
- Slow down after a Discover (or ad-hoc) idea and pressure-test it before proposing size
- See conflicting evidence (bull vs bear, aggressive vs conservative) instead of a one-sided pitch
- Carry forward past lessons on that ticker / setup type
- Produce a conviction-rated brief that can feed a **human-started** trade proposal

**What it does not do**
- Place, approve, or submit broker orders
- Replace Discover screening or deterministic SEPA/score math
- Auto-tune risk caps or strategy rules from lessons (E4b out of scope)
- Guarantee fills, profits, or that a stop will fill at the stop price

**Governing principle:** AI deliberates and explains; **deterministic risk + human approval** decide capital at risk.

---

## How to use it (trader) — paper first

| Step | What you do | What you get |
|------|-------------|--------------|
| 1 | From **Discover** detail → **Deep Analyze**, *or* open **Analysis** and enter a broker-valid ticker | Analysis page focused on that symbol |
| 2 | Trigger run (auto from deep-link or command bar) | Live committee stream: phases, tools, thinking |
| 3 | Watch / click phases when complete | Technical, Fundamental, Sentiment, News, Debate, Risk, Lessons |
| 4 | Read **Verdict** (position-aware: BUY, WAIT, HOLD, SELL, etc.) | Plain-language synthesis + suggested levels if provided |
| 5 | If BUY / STRONG_BUY and you agree | **Draft trade plan / create proposal** (explicit user action) |
| 6 | Proposal → risk gate → **your approval** | Same safety path as any other proposal — Analysis never bypasses it |

**Paper scope (current):** ad-hoc ticker + Discover handoff; stream + verdict UI; no live-mode conviction locks required yet.  
**Live scope (later):** stale-analysis warnings, stricter risk-panel consensus — see § Owner decisions. Draft Plan conviction gates in LIVE are implemented (OD-AN-05).

---

## Ownership (do not blur)

| Layer | Owner | Responsibility |
|-------|--------|----------------|
| Ticker validate, cooldown, trigger, SSE bus, UI | **Web** | Deterministic plumbing; fail closed if agent missing |
| Discover SEPA / scores / pivots | **Web (Discover)** | Ground truth for structure when context is passed in |
| Committee phases, conviction narrative, qualitative scores | **Agent** (`multi-perspective-analysis`) | Propose conviction + evidence only |
| Position size / risk caps | **Web risk engine** (AR-F07) | DEC-06; agent may *suggest*, never override |
| Create / edit trade **proposal** | **Web on user action** (preferred) | See decision OD-AN-01 |
| Approve & execute | **Human + execution gateway** | ADR-0001 |

### Adaptation vs TradingAgents research

TradingAgents ends with a **Portfolio Manager agent** that can green-light simulated trades. Altoguarda **does not**. Mapping:

| TradingAgents | Altoguarda |
|---------------|------------|
| Analyst team (4) | Phase 1 personas (same idea) |
| Bull/Bear researchers | Phase 2 debate |
| Trader agent | Suggests levels inside Analysis output; **does not** size against live caps alone |
| Risk management debate | Phase 4 three-way debate |
| Portfolio Manager (LLM) | **You** + approval gate + risk engine |

---

## Relationship to other features

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"15px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:3px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:3px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:3px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:3px
  Disc["Discover<br/>Qualified, On Deck, Actionable"]
  Ana["Analysis<br/>committee and conviction"]
  Prop["Draft proposal<br/>then the risk gate"]
  You(["You approve"])
  Broker(["Broker"])

  Disc ==> Ana
  Disc -.->|"setup, entry, stop, target"| Ana
  Ana ==> Prop
  Prop ==> You
  You ==> Broker


  class Disc,Prop web
  class Ana agent
  class You you
  class Broker broker

  linkStyle 0 stroke:#059669,stroke-width:3px
  linkStyle 1 stroke:#EA580C,stroke-width:2px
  linkStyle 2 stroke:#EA580C,stroke-width:3px
  linkStyle 3 stroke:#1D4ED8,stroke-width:3px
  linkStyle 4 stroke:#7C3AED,stroke-width:3px
```

- **Discover without Analysis:** allowed — trader may promote/plan from Discover alone.  
- **Analysis without Discover:** allowed in paper (manual ticker).  
- **Proposal without Analysis:** allowed only if product policy keeps a lighter path (OD-AN-02); default recommendation: **recommend** Analysis before first proposal on a name, do not hard-block Discover handoff in paper.

---

## Pipeline (6 phases) — product definition

Full agent procedure: `product-skills/common/multi-perspective-analysis/SKILL.md`.  
Summary for product/acceptance:

| Phase | Name | Output |
|-------|------|--------|
| 0 | Context | Instrument identity, portfolio snapshot, past lessons (inform, don’t override) |
| 1 | Four analysts | Technical / Fundamental / Sentiment / News reports (scores 0–10 + signals) |
| 2 | Bull/Bear debate | 2 rounds; structured bullCase / bearCase |
| 3 | Research synthesis | Synthesise analyst findings into a directional assessment |
| 4 | Risk debate | Aggressive / Conservative / Neutral → PROCEED / REDUCE_SIZE / PASS |
| 5 | Conviction | Position-aware verdict: **New Opportunity** (STRONG_BUY, BUY, WAIT, AVOID_NEW_LONG, SHORT_CANDIDATE), **Existing Position** (HOLD, REVIEW_EXISTING, SELL), or UNDERWEIGHT / REVIEW / INCOMPLETE. Actionable verdicts gated by risk-panel consensus — downgraded to INCOMPLETE if missing. |
| 6 | Persist result | Structured analysis artifact available to UI; **proposal only on user action** (OD-AN-01) |

**Data sources (agent tools):** momentum-mcp market/fundamentals/news tools; broker validate via web; portfolio + reflections via dashboard API. Gaps in tool data **degrade confidence / note risk**, never invent broker fills.

---

## UX (paper) — summary

Target experience is a **Decision Brief** (verdict-first; calm live progress; evidence below). Journeys J1–J5, layout, motion, AN-UX*: **[`feature-analysis-ux-journey.md`](feature-analysis-ux-journey.md)**.

| State | Minimum (prototype) | Target (vision) |
|-------|---------------------|-----------------|
| Empty | How to start | One-composition empty hero + CTA |
| Live | Phases + tools + cancel | Committee “stage” + slim tool ticker |
| Complete | Verdict + stepper + detail | Display-type conviction hero + magazine phase canvas |
| Error | Message + retry | Fail-closed `REVIEW`, no fake HOLD |
| From Discover | Symbol pre-filled | Context strip with SEPA/plan provenance |

Keyboard (target): `/` focus search, ↑↓ history, Tab phases, Esc clear.

---

## API (contract intent)

| Method | Path | Role |
|--------|------|------|
| POST | `/api/analysis/trigger` | Start run `{ symbol, setupType?, entry?, stop?, target? }` → 202 `{ runId, status }` |
| GET | `/api/analysis/stream?symbol=` | SSE phase/tool/thinking/complete/error |
| GET | `/api/analysis/trigger` | List active runs |
| DELETE | `/api/analysis/trigger?symbol=` | Cancel |

**Errors:** 400 missing symbol · 404 invalid ticker · 409 cooldown/in-progress · 422 halted · 503 agent not configured.

**Persistence target (OD-AN-03):** today runs are largely in-memory + proposal side-effects; paper hardening should persist analysis runs/results for reload after pod restart (same class of bug as Discover zombie scans).

---

## Safety (non-negotiable)

1. No order submission from Analysis or its skill.  
2. No live broker order credentials in the agent.  
3. Cooldown + ticker validation before expensive runs.  
4. Stream / agent timeouts; cancel must stop work.  
5. Lessons inform; they do not loosen DEC-06 caps.  
6. Suggested entry/stop/target are **hints** until risk engine + approval lock the payload.

---

## Acceptance criteria (paper) — definition of done for “Analysis works”

Evidence: `deploy/openshift/paper-anp-acceptance.sh` + manual/UI notes. Updated 2026-11-03.

| ID | Criterion | Paper evidence |
|----|-----------|----------------|
| AN-P1 | Broker-invalid ticker rejected before agent call | ✅ script (HTTP 400) |
| AN-P2 | Valid trigger returns 202 and SSE shows phase progress then `analysis.complete` or clean `analysis.error` | ✅ SOXL COMPLETED via `paper-verify-analysis.sh`; SSE used by LiveAnalysisPanel |
| AN-P3 | Completed UI shows conviction + at least analyst + debate + risk sections when agent returns them | ✅ SOXL SELL payload + script payload check |
| AN-P4 | Cancel stops an in-flight run (status FAILED/cancelled; no silent continue) | ✅ QQQ cancel → CANCELLED / FAILED aborted |
| AN-P5 | Cooldown prevents duplicate hammering same symbol | ✅ script (HTTP 409) |
| AN-P6 | Discover **Deep Analyze** opens Analysis with symbol (+ plan fields when present) | ✅ code: `/analysis?symbol=&auto=1&entry=&stop=&target=` |
| AN-P7 | BUY/STRONG_BUY exposes **user-driven** path to draft proposal; HOLD/SELL does not auto-create an executable proposal | ✅ SELL 422 + BUY fixture → proposal |
| AN-P8 | Creating a proposal still requires later human approval before any broker order | ✅ draft response + ADR-0001 path |
| AN-P9 | Docs: this file + tell-show-tell match the shipped paper behavior (no “LLM portfolio manager”) | ✅ |

---

## Implementation inventory (honest)

### Present in repo (after OD-AN approvals)

| Area | Notes |
|------|--------|
| Trigger / stream / cancel API | Hermes stream. The prompt requires `skill_view` of `multi-perspective-analysis` and sends a context packet (position, portfolio, lessons, regime snapshot, Discover hints). No `skill_view` persists as `REVIEW`. The prompt forbids proposal POST (OD-AN-01) |
| `analysis_runs` table + persist | OD-AN-03 — run lifecycle + result JSON |
| Draft Plan API | `POST /api/analysis/runs/:runId/draft-proposal` (BUY/STRONG_BUY only; `LIVE_CONVICTION_BLOCKED` in LIVE) |
| Live conviction gates (OD-AN-05) | UI + API block Draft Plan unless BUY/STRONG_BUY when `TRADING_MODE=LIVE`; PAPER uses same conviction rule with `CONVICTION_BLOCKED` |
| Live UI | Desk theater: `analysis-stage.css` atmosphere, journey rail, verdict band, magazine phases; Deep Analyze `auto=1`; Draft Plan CTA |
| Skill `multi-perspective-analysis` | v0.6.0 — one Hermes skill run. Context comes from the web packet. The skill does not curl the API or post alerts. Position-aware verdicts, JSON artifact, ad-hoc OK in paper |
| Paper ops | `paper-verify-analysis.sh` + `paper-anp-acceptance.sh`; `analysis_runs`; Hermes `mcp_servers.momentum-mcp` (stdio) |

### Still open (not blocking paper Analysis acceptance)

| Gap | Notes |
|-----|--------|
| Decision Brief UI (verdict-first, calm live, slim archive) | Target in `feature-analysis-ux-journey.md` — supersedes desk-theater-as-primary |
| Auto-analysis cron | Deferred |

---

## Owner decisions (APPROVED 2026-11-03)

| ID | Decision | Status |
|----|----------|--------|
| **OD-AN-01** | Web creates draft proposal **only** when user clicks Draft Plan (structured analysis JSON → web write). Agent must **not** silently POST `/api/proposals`. | ✅ Approved |
| **OD-AN-02** | Analysis **not** mandatory before every proposal in paper; strongly encouraged from Discover. | ✅ Approved |
| **OD-AN-03** | Persist analysis runs to DB (run id, symbol, status, phases/payload, timestamps). | ✅ Approved |
| **OD-AN-04** | Ad-hoc ticker allowed in paper (broker-validated); prefer Discover context when present. | ✅ Approved |
| **OD-AN-05** | Position-aware conviction (10 verdicts across 3 categories); block Draft Plan unless BUY/STRONG_BUY in **live** (`LIVE_CONVICTION_BLOCKED`). Actionable verdicts gated by risk-panel consensus — downgraded to INCOMPLETE when missing. Implemented after paper AN-P* evidence. | ✅ Approved + shipped |

Implementation may proceed against these decisions and paper acceptance AN-P1–P9 / AN-UX*.

---

## References

- Skill: `product-skills/common/multi-perspective-analysis/SKILL.md`
- UI skill: `product-skills/dashboard/dashboard-analysis/SKILL.md`  
- Discover: `feature-discovery.md`  
- Proposals / risk / approval: `feature-proposals.md`, AR-F06–F08, ADR-0001  
- Research: Xiao et al., *TradingAgents* (arXiv:2412.20138) — https://arxiv.org/abs/2412.20138  
- Prior UI notes retained conceptually from 2026-11-02 draft; status tables above supersede “fully built” claims where they conflict with ownership rules.
