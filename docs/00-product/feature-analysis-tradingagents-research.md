# Analysis research note — TradingAgents (TauricResearch)

**Date:** 2026-11-03  
**Clone studied (temp, not vendored):** `/tmp/altoguarda-research/TradingAgents` @ `c454491` (v0.7.1 line)  
**Upstream:** https://github.com/TauricResearch/TradingAgents · License **Apache-2.0**  
**Paper:** arXiv:2412.20138  
**Product spec this informs:** [`feature-analysis.md`](feature-analysis.md)  
**Rule:** study for **patterns**; do **not** rush-copy code into Altoguarda. No LLM order authority (ADR-0001 / AGENTS.md).

---

## 1. What TradingAgents is (from the repo, not the marketing blurb)

A **LangGraph** multi-agent desk:

1. **Analysts (parallel)** — market (technical), sentiment, news, fundamentals — each in a **private subgraph** with its own tools and message history.  
2. **Bull / Bear researchers** — bounded debate rounds.  
3. **Research Manager** — structured investment plan (5-tier rating).  
4. **Trader** — Buy/Hold/Sell + optional entry/stop/sizing text.  
5. **Risk trio** — aggressive / conservative / neutral, bounded rounds.  
6. **Portfolio Manager** — final 5-tier rating + thesis (their terminal decision maker).  
7. **Memory log** — settles past decisions into short lessons; injected mainly for the PM.

Their own graph comments: analysts run **side by side**; research debate starts only after all reports are in; memory runs alongside analysts; **only the Portfolio Manager** is intended to consume past lessons in the classic design.

---

## 2. Mapping to Altoguarda Analysis

| TradingAgents | Altoguarda Analysis | Use? |
|---------------|---------------------|------|
| Parallel analysts + isolated tool loops | Phase 1 personas (Hermes sequential skill today) | **Idea yes** — isolation & tool-round caps |
| Bull/Bear + round counter | Phase 2 | **Yes** — already aligned |
| Research Manager structured plan | Phase 3 synthesis | **Yes** — structured fields |
| Trader proposal (levels) | Suggested geometry in Analysis output | **Yes as hints** — not risk authority |
| Risk debate + round counter | Phase 4 | **Yes** |
| Portfolio Manager agent | **Human + risk gate + approval** | **No as authority** — keep narrative “verdict” role only if needed |
| Memory / reflection lessons | Reflections → prompt context | **Yes** — short lessons, inform only |
| LangGraph / multi-LLM DAG | Hermes single-agent skill + web SSE | **Do not vendor** their runtime |
| Yahoo / AV / Reddit vendors | Broker + momentum-mcp + our APIs | **Do not swap** blindly |
| Auto / simulated execution | Paper/live via our gateway | **Forbidden** for LLM |

**Conclusion:** The **committee shape and structured decision artifacts** help Analysis. The **PM-as-executor** and **Python LangGraph stack** do not belong in Altoguarda’s trust boundary.

---

## 3. Patterns worth stealing (conceptually)

### 3.1 Analyst tool-round budget + wrap-up
Each analyst subgraph allows a **max tool rounds**, then injects a wrap-up human message: write the report from what you have; say what you could not retrieve. Prevents tool loops from blowing recursion limits.

**Altoguarda implication:** Enforce per-persona tool budgets in the skill / Hermes run (or web-side timeout already present). Fail soft with “data gaps,” not infinite MCP calls.

### 3.2 Isolated analyst state
Analysts write **separate report keys** and do not share tool-call message streams mid-run. Avoids persona bleed and racey overwrites.

**Altoguarda implication:** Even in one Hermes transcript, require hard phase boundaries and “you are now X” resets (skill already says this — keep it mandatory in acceptance).

### 3.3 Bounded debate routers
- Invest debate: stop after `2 × max_debate_rounds` → Research Manager.  
- Risk debate: stop after `3 × max_risk_discuss_rounds` → Portfolio Manager.  
Path maps include **every** legal next node so a bad speaker label cannot crash the graph.

**Altoguarda implication:** Document fixed round counts in the skill (e.g. 2 bull/bear rounds, N risk turns). UI phases should not hang waiting for open-ended debate.

### 3.4 Structured outputs for decision agents
Pydantic schemas for Research Plan, Trader Proposal, Portfolio Decision, Sentiment report. Field descriptions **are** the output instructions. Helpers coerce bad LLM numbers (`"N/A"`, `"15%"`, `"$1,234"`) so one bad field does not discard the whole decision.

**Altoguarda implication:** Prefer **JSON schema** from agent → web (OD-AN-01) with the same coercion rules. Do not grep free prose for conviction when structured output is available.

### 3.5 Rating hygiene — `REVIEW` ≠ `Hold`
If a rating cannot be parsed, they emit **`REVIEW`**, not Hold. Silent Hold pollution poisons memory and later runs.

**Altoguarda implication:** Add **`REVIEW` / incomplete** to Analysis status when conviction missing or stream truncated. UI: “re-run / human review,” not fake HOLD.

### 3.6 Hold guidance
Conflicting arguments alone are **not** a reason to Hold; Hold only when evidence remains balanced or too thin after weighing.

**Altoguarda implication:** Keep this wording in Research Manager / conviction prompts (skill + web system prompt).

### 3.7 Compact reflections
Lessons are **2–4 plain sentences**, with an explicit **holding-window** caveat (short outcome windows must not “disprove” a longer thesis).

**Altoguarda implication:** Align reflection → Analysis injection format with this compactness (already similar intent in our learning loop).

### 3.8 Deterministic instrument identity at run start
`instrument_context` resolved once and injected so personas do not invent company/sector.

**Altoguarda implication:** Web should resolve identity (broker / fundamentals) **before** or at start of Analysis and pass it into the prompt (Phase 0), not trust the LLM alone.

---

## 4. Hard no-gos (do not “use” these)

1. **LLM Portfolio Manager as capital authority** — violates ADR-0001.  
2. **Vendoring LangGraph / their CLI / backtest harness** into Altoguarda web — wrong runtime, wrong trust model.  
3. **Copy-paste of their data vendor layer** — we already have broker + MCP policy.  
4. **Silent agent POST of executable proposals** — same OD-AN-01 concern; their Trader/PM path assumes the desk acts on the PM.  
5. **Treating research backtest returns as paper validation for live** — different product; our paper ladder stays ours.

Apache-2.0 allows use with attribution if we ever vendor snippets; **default is patterns only**, not a subtree in this monorepo.

---

## 5. Gaps in our current skill vs upstream maturity

| Topic | TradingAgents | Our `multi-perspective-analysis` (today) |
|-------|---------------|------------------------------------------|
| Runtime | Multi-node LangGraph | Single Hermes sequential skill |
| Analysts | Parallel subgraphs | Sequential in one transcript |
| Final authority | PM agent | Spec says human (correct) — **code/prompt still push agent → `/api/proposals`** |
| Structured schemas | First-class Pydantic | Prompted JSON — less hardened |
| Unparseable rating | `REVIEW` | Not clearly specified |
| Tool loops | Hard max rounds + wrap-up | Timeouts at web layer; skill less explicit |
| Naming | “Market” analyst | “Technical” analyst — fine; keep trader-facing “Technical” |

---

## 6. Recommended use in Altoguarda (still docs-only)

**Adopt into Analysis definition / later implementation (after OD-AN-*):**
1. Structured JSON contracts inspired by `ResearchPlan` / `TraderProposal` / `PortfolioDecision` — but rename final step to **Conviction Verdict** owned by Analysis output, not “PM approve.”  
2. `REVIEW` incomplete state.  
3. Explicit debate round caps + tool-round wrap-up language in the skill.  
4. Web-owned identity + portfolio context injection (Phase 0).  
5. Keep human = portfolio manager in tell-show-tell and README.

**Do not schedule:** porting `tradingagents/graph`, their memory settlement against Yahoo prices, or their portfolio manager node as an approval gate.

---

## 7. Temp clone hygiene

- Location: `/tmp/altoguarda-research/TradingAgents` (local research only).  
- **Not** a git submodule of AlphaRadar.  
- Safe to delete anytime: `rm -rf /tmp/altoguarda-research`.

---

## 8. Owner takeaway

Yes — TradingAgents is **helpful as a design reference** for Analysis (committee shape, structured decisions, debate bounds, rating hygiene, memory lessons).  
No — it is **not** a drop-in Analysis implementation, and its **PM-as-final-trader** path must stay outside Altoguarda.

Next coding only after OD-AN-01 / OD-AN-03 (and preferably OD-AN-04 skill prerequisite rewrite), using this note as the pattern checklist.
