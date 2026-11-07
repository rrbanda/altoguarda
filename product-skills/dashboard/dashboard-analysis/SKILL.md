---
name: dashboard-analysis
description: >
  Decision Brief UI for one-symbol Analysis (AR-F03, AR-F05). Verdict first,
  calm phase progress, evidence below. Use when building or changing /analysis.
  Draft Plan creates a proposal for human approval and never submits a broker order.
version: 1.0.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Analysis, Conviction, Decision-Brief, Swing-Trading]
    related_skills: [multi-perspective-analysis, evaluate-setup, evaluate-candidate, draft-trade-plan, dashboard-discovery, dashboard-approval]
---

# Dashboard — Analysis Decision Brief

**A research brief, not an order ticket.** Conviction is an explanation.
Only the human Draft Plan action may create a proposal, and that proposal
still passes the risk gate and human approval. This page never submits,
approves, or cancels a broker order.

Sources, in this order when they disagree: [feature-analysis-ui-lifecycle.md](../../../docs/00-product/feature-analysis-ui-lifecycle.md) for the run machine, [feature-analysis-ux-journey.md](../../../docs/00-product/feature-analysis-ux-journey.md) for layout, [feature-analysis.md](../../../docs/00-product/feature-analysis.md) for ownership and OD-AN-01…05. The journey doc retires committee-theater as the primary screen. Do not build persona stations as the first viewport.

The agent procedure is `multi-perspective-analysis`. This skill is only the page.

## Ownership

| Layer | Owner | This page may |
|-------|--------|----------------|
| Ticker check, cooldown, trigger, SSE, persistence | Web | Call the analysis APIs |
| SEPA, base score, pivot | Discover web orchestrator | Show them when the deep link passed them |
| Committee narrative and conviction | `multi-perspective-analysis` | Render the returned artifact |
| Position size and DEC-06 caps | Web risk engine | Show hints only |
| Proposal write | Web, after the user clicks Draft Plan | `POST /api/analysis/runs/:runId/draft-proposal` |
| Approve and submit | Human + execution gateway | Link to `/proposals`. Never call approve or order routes |

Analysis is not required before every paper proposal (OD-AN-02). Do not add a gate that blocks Discover from planning without this page.

## Mode badge

Show the server mode from `GET /api/settings/mode`. PAPER and LIVE must both be readable. A browser `localStorage` flag is not the execution mode. Draft Plan blocking uses that same server mode.

## Screen states

Match the backend. Do not invent a sixth state.

| State | When | What the trader sees |
|-------|------|----------------------|
| IdleEmpty | No runs, nothing in flight | One centered composition: what this page is, a ticker field, a link to Discover. No archive rail. |
| IdleHistory | Runs exist, none running | Slim archive plus the Decision Brief of the selected run |
| Live | `POST /api/analysis/trigger` returned RUNNING | Horizontal phase checklist and one ephemeral status line. Stop calls `DELETE /api/analysis/trigger?symbol=` |
| Complete | `analysis.complete` and status COMPLETED or REVIEW | Verdict band, thesis, levels, actions. Evidence tabs below, opened to the first phase that has data |
| Failed | `analysis.error`, FAILED, or CANCELLED | The error, any phases that did finish, and Retry. Do not invent a HOLD conviction |

Live progress replaces the split brief until the run completes. On `analysis.complete`, refresh `GET /api/analysis/runs`, select that `runId`, and leave the Live state without asking the trader to refresh.

## Layout

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart LR
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  Head["Header<br/>Analysis · server mode · ticker"]
  subgraph desk["Brief"]
    direction LR
    Archive["Slim archive<br/>symbol and conviction"]
    Decision["Decision panel<br/>thesis, levels, Draft plan"]
    Evidence["Evidence<br/>tech, fund, sentiment, news, debate, risk, lessons"]
  end
  Head ==> desk
  class Head,Archive you
  class Decision agent
  class Evidence web
  style desk fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412
```

Empty and Live do not show a competing history column. Archive chips must not wrap into a second dashboard.

Conviction is the only loud element. Entry, stop, and target are typography, not order buttons. Levels are hints until the risk engine and approval lock a proposal.

## Phases

Live checklist order, matching the SSE stream:

`technical → fundamental → sentiment → news → debate → risk`

Labels: Technical, Fundamental, Sentiment, News, Debate, Risk.

`lessons` is not a live stream phase. Past lessons are injected into the agent prompt and shown in the completed brief when the artifact contains them.

## Journeys

**From Discover.** Deep Analyze opens `/analysis?symbol=&auto=1&entry=&stop=&target=&setup=`. Auto-trigger once. Keep the Discover plan context visible. After a draft, go to `/proposals?id=`.

**Ad-hoc ticker.** Allowed. Context label is Manual. OD-AN-04 records this for paper; this page does not add a live-only ban the decision did not write.

**Past run.** Selecting an archive row loads the stored brief. It does not open a new stream. Re-run starts a new run and must surface cooldown (HTTP 409) instead of hammering.

**Failure.** Calm error and Retry. Never display a fake HOLD to fill an empty verdict.

## Draft Plan

Allowed only when conviction normalizes to BUY or STRONG_BUY and the run has no `proposalId` yet (OD-AN-01, OD-AN-05).

| Server mode | Non-BUY conviction | API code |
|-------------|--------------------|----------|
| PAPER | Muted unavailable state | `CONVICTION_BLOCKED` |
| LIVE | Explicit block naming the conviction | `LIVE_CONVICTION_BLOCKED` |

The button copy must say that Draft Plan creates a proposal for approval and does not send an order. Do not style it as a broker submit.

When `proposalId` is present, the action is **Open proposal**.

## API

| Call | Role |
|------|------|
| `POST /api/analysis/trigger` | `{ symbol, setupType?, entry?, stop?, target? }` → 202 `{ runId, status: RUNNING, symbol }` |
| `GET /api/analysis/stream?symbol=` | SSE: `analysis.waiting`, `analysis.started`, `phase.active`, `phase.tool`, `phase.complete`, `agent.thinking`, `agent.writing`, `agent.tool`, `analysis.complete`, `analysis.error` |
| `GET /api/analysis/runs` | History. Must survive reload (OD-AN-03, AN-UX7) |
| `DELETE /api/analysis/trigger?symbol=` | Cancel. Status becomes CANCELLED or FAILED. No silent continue |
| `POST /api/analysis/runs/:runId/draft-proposal` | User-triggered proposal write |

Fail closed on 400 missing symbol, 404 invalid ticker, 409 cooldown or in progress, 422 halted, and 503 agent not configured. The browser never calls Hermes directly.

## Do not build

- Persona stations or a committee stage as the first viewport
- A permanent history rail on the empty screen
- A "select a phase" prompt after the brief is complete
- Win probabilities or guaranteed-return copy
- Any control that changes `TRADING_MODE`, risk caps, or broker credentials
- Agent-initiated `POST /api/proposals` from this screen

## Acceptance

AN-UX1 one composition. AN-UX2 verdict readable within two seconds of completion. AN-UX3 progress without a log wall. AN-UX4 Draft Plan cannot be mistaken for submit. AN-UX5 empty, live, complete, and error are distinct. AN-UX6 Discover context is preserved. AN-UX7 history survives reload.
