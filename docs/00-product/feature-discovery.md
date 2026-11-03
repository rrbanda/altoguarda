# Altoguarda — Discover

**Status:** IMPLEMENTED (Phases A–E)
**Date:** 2026-11-03
**PRD ID:** AR-F02 (Universe and Discovery)
**Decision Refs:** DEC-04, DEC-05, DEC-06

**Shipped vs deferred polish:** Core pipeline, enrichment, briefing, promote→plan, monitoring/alerts, Discover↔proposal funnel, catalysts/news in detail, scan-time auto-promote (≤10% pivot), and 20-day price sparklines with pivot overlay are shipped. Detail panel chart sync: live quote (fallback last close → scan), SMA50/SMA200 overlays from the same 252-day bars, Entry/Stop/Target/Pivot lines, plan-freshness warnings + sync-to-live draft, and auto-draft trade plan on detail open when no saved plan (upgrades scan→close→live; never overwrites saved/manual edits until Save). Quality floors: min price $5, min 50d avg volume 200k, drop pivots with \|distance\| > 35%; scan writes deterministic explanation + actionable pivot immediately. **Paper-first ops:** each scan merges active pipeline symbols into the universe, invalidates SEPA/quality failures (incl. insufficient history), and clamps agent pivots to the actionable floor. Ops: `deploy/openshift/paper-rollout-discover.sh`, `paper-verify-discover.sh`, `poll-paper-scan.sh`, `mirror-discover-skills.sh paper`. Live-namespace skill mirror remains deferred. **E4 learning never auto-tunes strategy/risk caps** (lessons append only — intentional, not a backlog item).

---

## Product Definition

Discover is an autonomous, agent-assisted swing trading opportunity discovery and lifecycle management feature.

It continuously examines a broad, configurable universe of US stocks to identify high-quality swing trading setups using validated technical indicators, strategy rules, market conditions, volume behavior, and relevant catalysts.

AI agents proactively investigate promising candidates, evaluate supporting and conflicting evidence, explain opportunities, and recommend which stocks deserve the trader's attention.

Discover maintains a persistent, evolving pipeline of opportunities organized into **Qualified**, **On Deck**, and **Actionable** views. Rather than returning a disposable ranked list, it tracks how individual setups develop over days or weeks, detects improvements and invalidations, and identifies when predefined entry conditions are satisfied.

> **Not the Watchlist tab.** The sidebar **Watchlist** (`/watchlist`, see `feature-alerts.md`) is a separate feature: trader-curated symbols with buy points and proximity alerts. Discover’s first pipeline stage is **Qualified** (internal stage id may still be `WATCHLIST` in the DB). Do not merge these UIs or data models.

The feature provides transparent opportunity rankings, evidence-based explanations, key price levels, setup histories, and timely alerts. It minimizes repetitive manual screening while allowing the trader to review, reject, defer, and prioritize candidates.

Technical calculations, strategy eligibility, and entry triggers are determined by reproducible rules. AI agents provide contextual research, interpretation, and workflow recommendations without independently authorizing trades.

When an opportunity becomes actionable, Discover hands the validated setup and supporting evidence to Altoguarda's trade planning, risk assessment, and human-approved execution workflow.

**Success criterion:** A trader can open Discover and immediately understand which stocks are worth watching, which setups have improved or deteriorated, which opportunities require attention now, and why — without having to manually screen and analyze hundreds of stocks.

**Governing principle:** Discover's objective is not to find the most stocks or generate the most buy signals. It is to reduce thousands of potential stocks into a small number of evidence-backed opportunities that are worth a trader's attention.

---

## 1. Opportunity Lifecycle

### Three-Stage Pipeline

| Stage | Purpose | Count | Entry Criteria | Exit |
|-------|---------|-------|----------------|------|
| **Qualified** | Track stocks with valid uptrend structure | 20-50 | Passes SEPA template (≥5/8), base score ≥40 | Promote to On Deck, or remove (setup broke) |
| **On Deck** | Monitor stocks where a setup is forming | 5-15 | Approaching pivot (within 15%), preliminary trade plan defined | Promote to Actionable, or demote back |
| **Actionable** | Ready to trade — complete plan, alert set | 1-5 | Within 5% of entry, full trade plan, no blocking catalysts | Execute, expire, or invalidate |

### Candidate State Machine

```
            ┌──────────┐
   scan ──→ │ WATCHLIST │ ←── manual add
            └────┬─────┘
                 │ promote (setup forming, within 15% of pivot)
                 ▼
            ┌──────────┐
            │ ON DECK  │ ←── auto-promote (within 10% of pivot)
            └────┬─────┘
                 │ promote (trade plan complete, within 5%)
                 ▼
            ┌────────────┐
            │ ACTIONABLE │ ←── alert set at entry level
            └────┬───────┘
                 │ alert fires → hand off to trade planning
                 ▼
            ┌──────────┐
            │ EXECUTED  │ → trade proposal workflow
            └──────────┘

  At any stage:
    REJECT (with reason) → removed, logged for learning
    DEMOTE ← (setup deteriorated) → previous stage
    INVALIDATE (SEPA broke, stop hit, earnings) → removed with flag
```

---

## 2. Three Layers

### 2.1 Backend (Deterministic)

Everything in this layer produces the same output for the same input, every time. No LLM involvement.

**Nightly Pipeline (runs at ~4:30 PM ET after market close):**

| Step | Operation | Input | Output |
|------|-----------|-------|--------|
| Universe build | Fetch broker movers + most active + re-scan existing watchlist | Broker API | 40-60 symbols |
| Bar fetch | 252 daily bars per symbol + SPY benchmark | Broker market data API | OHLCV arrays |
| SEPA check | 8-point trend template (deterministic math on bars) | OHLCV | Pass/fail per criterion, count |
| Disqualification | RSI>80, below falling 200 SMA, earnings ≤3 days | OHLCV + fundamentals | Reject list with reasons |
| Base score | MA alignment (0-20), RS vs SPY (0-15), volume (0-10), trend (0-10) | OHLCV | 0-55 per stock |
| Pivot detection | Identify resistance/breakout level from price structure | OHLCV | Pivot price, distance % |
| Volume profile | Classify accumulation/distribution/neutral from volume behavior | OHLCV | Signal per stock |
| Pipeline update | Add new qualifiers to Watchlist, flag invalidated stocks | Pipeline state + new scores | Updated three-list state |

**Intraday Monitoring (during market hours):**

| Operation | Trigger | Action |
|-----------|---------|--------|
| Price alert check | Every 5 min | Compare Actionable stocks' current price vs planned entry. Fire alert if within 1%. |
| Setup invalidation | After close daily | Re-check SEPA on all pipeline stocks. Flag/remove any that broke template. |
| Auto-promote | After close daily | If Watchlist stock is now within 10% of pivot, suggest promotion to On Deck. |

**Risk Calculation (per candidate, on demand):**

```
account_equity       = broker.getBalances().equity
per_trade_risk_pct   = regime_risk_table[current_regime]  // 0.25% – 0.75%
per_trade_risk_amt   = account_equity × per_trade_risk_pct
stop_distance        = entry_price - stop_price
position_size_shares = floor(per_trade_risk_amt / stop_distance)
position_value       = position_size_shares × entry_price
concentration_pct    = position_value / account_equity
// Reject if concentration_pct > 8% per DEC-06
```

### 2.2 Agent (AI)

The agent performs five bounded jobs. It does not compute scores, check SEPA templates, or determine position sizes. It interprets, explains, and researches.

**Job 1 — Candidate Explanation (per stock, during nightly scan)**
Given: the stock's pre-computed data (score, SEPA results, bars, pivot, volume signal)
Agent calls: `get_tv_analysis`, `get_fundamentals`
Agent produces: one paragraph explaining why this stock made the list, what to watch for, and what could invalidate it.

Example output:
```
"NVDA — Score 61, SEPA 7/8. Price is above all major MAs in a clean uptrend.
Currently consolidating 8% below the $380 pivot. Volume has declined 35% over
the past 2 weeks, suggesting sellers are exhausted. Relative strength vs SPY
is 72 — above average but not extreme. EPS grew 28% last quarter. Next
earnings: Dec 15 (44 days away, safe). Watch for a move above $380 on volume
≥1.5× average as the breakout trigger. Invalidation: a close below the 50 SMA
at $352 would break the consolidation structure."
```

**Job 2 — Morning Briefing (daily, ~8:15 AM ET)**
Agent reviews: pipeline state, overnight changes, market conditions
Agent produces: concise summary of what happened and what needs the trader's attention.

**Job 3 — Deep Analysis (on demand)**
The existing 6-phase multi-perspective analysis pipeline. Triggered when the trader clicks "Analyze" on a specific candidate.

**Job 4 — Trade Plan Suggestion (on demand)**
When the trader promotes a stock to On Deck or Actionable, the agent suggests entry, stop, and target levels with reasoning. The trader reviews and adjusts.

**Job 5 — Post-Trade Learning (after each closed trade)**
Agent generates a reflection. Tracks which setup types and pipeline stages produce positive expectancy. Feeds insights back into future explanations.

### 2.3 UI/UX

**Design Principles:**
- The page should answer "what needs my attention?" in under 10 seconds
- Information density without clutter — a trader's terminal, not a consumer app
- Every number must be explainable — hover/click reveals the reasoning
- Actions are contextual — what you can do depends on which list the stock is in
- The three lists ARE the page, not a secondary view behind a "Run Scan" button

**Page Structure:**

```
┌──────────────────────────────────────────────────────────────┐
│  MARKET CONTEXT BAR                                          │
│  MODERATE · SPY +0.4% · QQQ +0.6% · VIX 14.2 · 64% >200MA │
├──────────────────────────────────────────────────────────────┤
│  MORNING BRIEFING (collapsible)                              │
│  "2 new candidates overnight. NVDA 3% from pivot. ONON      │
│   has earnings in 5 days — consider reviewing."              │
│  [Review New] [Check Alerts] [Refresh Pipeline]              │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │ QUALIFIED    │ │  ON DECK    │ │ ACTIONABLE  │           │
│  │ 23 stocks    │ │  8 stocks   │ │  3 stocks   │           │
│  │              │ │             │ │             │           │
│  │ ┌─────────┐ │ │ ┌─────────┐│ │ ┌─────────┐│           │
│  │ │ NVDA 61 │ │ │ │ META 72 ││ │ │ AEHR 85 ││           │
│  │ │ 7/8 ▁▃▅ │ │ │ │ Plan ✓  ││ │ │ 🔔 Alert││           │
│  │ │ 8% away │ │ │ │ 4% away ││ │ │ At pivot ││           │
│  │ │ [→] [✕] │ │ │ │ [→] [📝]││ │ │ [Execute]││           │
│  │ └─────────┘ │ │ └─────────┘│ │ └─────────┘│           │
│  │ ┌─────────┐ │ │ ┌─────────┐│ │ ┌─────────┐│           │
│  │ │ AAPL 57 │ │ │ │ CELH 68 ││ │ │ ONON 82 ││           │
│  │ │ 7/8 ▁▂▃ │ │ │ │ Plan ✓  ││ │ │ ⚠ Earn5d││           │
│  │ │ 12% away│ │ │ │ 7% away ││ │ │ 2% away ││           │
│  │ │ [→] [✕] │ │ │ │ [→] [📝]││ │ │ [Execute]││           │
│  │ └─────────┘ │ │ └─────────┘│ │ └─────────┘│           │
│  │  ...more    │ │  ...more   │ │             │           │
│  └─────────────┘ └─────────────┘ └─────────────┘           │
│                                                              │
│  Clicking any card opens the DETAIL PANEL (right side-over) │
└──────────────────────────────────────────────────────────────┘
```

**Candidate Card (per stock, per list):**

| Element | Watchlist Card | On Deck Card | Actionable Card |
|---------|----------------|--------------|-----------------|
| Symbol + name | Always | Always | Always |
| Score + SEPA count | `61 · 7/8` | `72 · 8/8` | `85 · 8/8` |
| One-line reason | From agent | From agent | From agent |
| Sparkline | 20-day price shape | 20-day with pivot line | 5-day with entry line |
| Key metric | Distance to pivot | Distance to entry | Time to earnings |
| Volume signal | Accumulation indicator | Volume vs average | Volume confirmation |
| Days in list | `3 days` | `8 days` | `2 days` |
| Primary action | [Promote →] | [Promote →] | [Execute →] |
| Secondary | [Reject ✕] | [Plan 📝] [Demote ←] | [Alert 🔔] [Demote ←] |

**Detail Panel (right slide-over, when card is clicked):**

1. **Header:** Symbol, score badge, SEPA count, list badge, days tracked
2. **Chart:** Candlestick (90d) with MA overlays + entry/stop/target lines
3. **Agent Explanation:** The plain-English paragraph — why this stock, what to watch
4. **SEPA Checklist:** 8-point pass/fail with actual computed values
5. **Trade Plan:** Entry, stop, target, R:R, position size (editable if On Deck/Actionable)
6. **Score Breakdown:** Visual bar showing base (0-55) + TV consensus (0-30) + fundamentals (0-15)
7. **Catalysts:** Earnings date, recent news headlines, ex-dividend
8. **History:** Score trend chart over days, when it was added, list transitions
9. **Risk Check:** Position size, concentration %, portfolio heat impact
10. **Actions:** Promote, Demote, Reject, Analyze, Draft Plan

---

## 3. Implementation Plan

### Phase A — Data Model + API
**Goal:** The three-list pipeline exists in the database and can be operated via API.  
**Status:** ✅ Shipped

| Task | Description | Status |
|------|-------------|--------|
| A1 | `discover_candidates` table | ✅ |
| A2 | Candidate service: promote, demote, reject, update plan, list by stage | ✅ |
| A3 | `GET /api/discover/candidates` (+ optional `?stage=`) | ✅ |
| A4 | `POST /api/discover/candidates/:id?action=promote` | ✅ |
| A5 | `DELETE /api/discover/candidates/:id` with `{ reason }` | ✅ |
| A6 | `PUT /api/discover/candidates/:id` trade plan body | ✅ |
| A7 | Scan writes to `discover_candidates` (`POST /api/discover/scan`) | ✅ |
| A8 | Re-scan + invalidation on Refresh / rehydrate | ✅ |

### Phase B — Agent Integration
**Goal:** Each candidate gets a plain-English explanation; morning briefing works.

**Ownership (locked):** The **web orchestrator** owns universe build, bars, SEPA, base score, pivot, and `discover_candidates` persistence. Hermes **never** owns bulk universe scoring. Agent Job 1 is **enrichment only** via the `evaluate-candidate` skill. Cron triggers `POST /api/discover/scan` (not bulk `POST /api/discover`). Deterministic explanation/pivot is the hard fallback on agent timeout or null.

| Task | Description | Status |
|------|-------------|--------|
| B1 | `evaluate-candidate` enrichment → explanation / pivot / setup | ✅ |
| B2 | `GET /api/discover/briefing` + morning-briefing Discover section + UI card | ✅ |
| B3 | Promote → On Deck suggests trade plan (`draft-trade-plan` + deterministic fallback) | ✅ |
| B4 | Scan enrichment with timeout circuit-breaker | ✅ |

### Phase C — UI Redesign
**Goal:** Three-column pipeline board (not disposable scan results).  
**Status:** ✅ Shipped

| Task | Description | Status |
|------|-------------|--------|
| C1 | Market context bar | ✅ |
| C2 | Discover briefing card | ✅ |
| C3 | Qualified / On Deck / Actionable board | ✅ |
| C4 | Candidate cards + score sparkline | ✅ |
| C5 | Promote / demote / reject modal / plan | ✅ |
| C6 | Detail panel: chart, explanation, SEPA, editable plan, history | ✅ |
| C7 | Refresh Pipeline + live progress | ✅ |
| C8 | Score breakdown | ✅ |
| C9 | Trade plan editor with R:R | ✅ |
| C10 | Per-column empty states | ✅ |

### Phase D — Monitoring + Alerts
**Goal:** Track changes and alert the trader.  
**Status:** ✅ Shipped

| Task | Description | Status |
|------|-------------|--------|
| D1 | SEPA re-check invalidation on scan | ✅ |
| D2 | `GET /api/discover/suggestions` (10–15% forming band; ≤10% auto-promotes) | ✅ |
| D2b | Scan-time auto-promote WATCHLIST→ON_DECK when \|dist\| ≤10% + draft plan | ✅ |
| D3 | Discover alert poller → `alerts` table (`POST /api/discover/alerts/poll`) | ✅ |
| D4 | Extra invalidation: SEPA &lt;5, price below SMA50, RS cliff (&lt;30), quality floors, failed pre-filter, insufficient history | ✅ |
| D5 | Score / stage history in detail panel | ✅ |
| D6 | Detail catalysts: earnings + headlines + ex-div | ✅ |
| D7 | Card sparkline: 20-day closes + pivot reference (fallback: score history) | ✅ |

**Invalidation thresholds (deterministic):** reject active candidates when re-scan shows SEPA passCount &lt; 5, last close below SMA50, relative strength &lt; 30, price &lt; $5, 50d avg volume &lt; 200k, failed SEPA/quality pre-filter, or insufficient history (&lt;50 bars). Active pipeline symbols are always merged into the scan universe so stuck junk cannot skip re-check.

### Phase E — Learning + Performance
**Goal:** Improve over time via linked outcomes.  
**Status:** ✅ Shipped

**Durable link:** `proposals.discover_candidate_id` (nullable FK-style integer to `discover_candidates.id`). Set on Discover execute / handoff. Positions remain linked via `proposal_id`.

| Task | Description | Status |
|------|-------------|--------|
| E1 | `GET /api/discover/funnel` — stage counts → executed → linked closed positions | ✅ |
| E2 | Post-trade linking via `discoverCandidateId` on proposals | ✅ |
| E3 | Setup-type win rates for Discover-linked executions | ✅ (funnel + performance) |
| E4 | Reflection create appends lesson note to candidate `stageHistory` / `riskNote` | ✅ |
| E4b | Autonomous strategy/risk rule changes from learning | ❌ Out of scope (AGENTS.md / fail-closed caps) |

### API surface (canonical)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/discover/scan` | Deterministic pipeline + enrichment |
| GET | `/api/discover/candidates` | Pipeline board |
| POST | `/api/discover/candidates/:id?action=promote\|demote\|alert\|execute` | Lifecycle |
| PUT | `/api/discover/candidates/:id` | Trade plan |
| DELETE | `/api/discover/candidates/:id` | Reject |
| GET | `/api/discover/briefing` | Ranked Discover attention feed (`headline`, `topActions`, tight buckets) |
| GET | `/api/discover/suggestions` | Auto-promote suggestions |
| POST | `/api/discover/alerts/poll` | Fire Discover price alerts |
| GET | `/api/discover/funnel` | Funnel + setup stats |

---

## 4. Agent Skills and Tools

### Skills → Jobs Mapping

| Agent Job | Existing Skill | Status | Tools Used |
|-----------|---------------|--------|------------|
| Job 1: Candidate Enrichment | `evaluate-candidate` | ✅ v2.0 — enrichment-only contract (explanation + pivot) | `get_tv_analysis`, `get_fundamentals`, `get_historical_data` |
| Job 2: Morning Briefing | `morning-briefing` | ✅ Discover Pipeline Changes section + `GET /api/discover/briefing` | `assess-market-regime` tools + pipeline state |
| Job 3: Deep Analysis | `multi-perspective-analysis` | ✅ Exists, working | Full momentum-mcp suite |
| Job 4: Trade Plan Suggestion | `draft-trade-plan` + `evaluate-setup` | ✅ Exists | `get_historical_data`, `analyze_technicals`, `get_fundamentals` |
| Job 5: Post-Trade Learning | `trade-reflection` | ✅ Exists | Pipeline state + trade outcome data |
| Regime Assessment | `assess-market-regime` | ✅ Exists, working | `detect_macro_regime`, `analyze_breadth`, `get_tv_analysis` |
| Catalyst Check | `analyze-catalysts` | ✅ Exists | `get_fundamentals`, broker news API |

### Skill Updates Needed

**`evaluate-candidate` (Job 1 — done in skill v2.0):**
- Accepts pre-computed SEPA/base/RS/volume/pivot from the web orchestrator (does not re-score base SEPA)
- Required output: `explanation`, `pivotPrice`, `distanceToPivot`, plus setup/entry/stop/target
- Tools: `get_tv_analysis`, `get_fundamentals`, optional history

**`morning-briefing` (Job 2):**
- Includes required section **Discover Pipeline Changes** (new Qualified, approaching pivot, deteriorating/invalidated, earnings risk)
- Web also exposes deterministic `GET /api/discover/briefing` for the Discover UI card

**`dashboard-discovery` (UI skill — done in skill v2.0):**
- Three-column Qualified / On Deck / Actionable board
- Refresh Pipeline → web `POST /api/discover/scan`
- Distinct from Alerts Watchlist tab (`/watchlist`)

### Momentum-MCP Tools Used by Discover

| Tool | Used By | Purpose | Reliability |
|------|---------|---------|-------------|
| `get_tv_analysis` | Job 1, Regime | TradingView 26-indicator consensus | ✅ Reliable |
| `get_fundamentals` | Job 1, Catalysts | P/E, EPS growth, earnings date, sector | ✅ Reliable |
| `get_historical_data` | Job 1, Job 4 | OHLCV bars for pattern analysis | ✅ Reliable |
| `analyze_technicals` | Regime, Job 4 | RSI, MACD, MA signals | ✅ Reliable |
| `detect_macro_regime` | Regime | Market regime classification | ✅ Reliable |
| `analyze_breadth` | Regime | Market internals, breadth % | ✅ Reliable |

### Broker API Calls (deterministic, no agent needed)

| API | Used By | Purpose |
|-----|---------|---------|
| `getHistoricalBars` | Nightly scan, chart | 252 daily OHLCV bars per stock |
| `getMarketMovers` | Universe builder | Top gainers/losers for universe |
| `getMostActiveStocks` | Universe builder | Volume leaders for universe |
| `getMarketClock` | Market context | Open/close status |
| `getQuote` | Real-time monitoring | Current price for alert checks |
| `getBalances` | Risk calculation | Account equity for position sizing |
| `getPositions` | Risk calculation | Existing positions for concentration check |
| `getNews` | Catalyst display | Recent headlines per stock |

---

## 5. UI Design Specification

### Design Language

The Discover UI follows a **dense terminal aesthetic** — optimized for information scanning, not casual browsing. Design principles from studying TradingView, Bloomberg, Fortress Dashboard, and Ticker:

**Color discipline:**
- Green (`--color-profit`) and red (`--color-loss`) are reserved EXCLUSIVELY for price direction (gain/loss). Never for buttons, badges, or decorative elements.
- Accent (`--accent`, indigo/violet) for interactive elements: active tabs, buttons, selected states.
- All other elements use the neutral gray scale (`--text-primary`, `--text-secondary`, `--text-muted`).
- Candidate card borders: subtle `--border` by default. Accent border only for the selected/active card.

**Typography:**
- All prices, scores, and percentages in `tabular-nums` (monospace numerals) for column alignment.
- Symbol names: bold, 13-14px.
- Secondary text (company name, explanations): regular weight, `--text-secondary`, 11-12px.
- Section labels: uppercase, letter-spaced, `--text-muted`, 10px — the existing pattern in the design system.

**Density:**
- Cards are compact: ~80px height for Watchlist cards, ~100px for On Deck, ~120px for Actionable.
- No excessive padding. 12px internal padding, 8px gap between cards.
- Columns scroll independently — each list is its own scrollable container.

**Surfaces:**
- Three columns sit directly on the page background. No outer card wrapping each column.
- Column headers are sticky. Column content scrolls beneath.
- The detail panel is a right side-over with subtle shadow, no heavy backdrop blur.

### Page Layout (Desktop ≥1280px)

```
┌──────────────────────────────────────────────────────────────────┐
│ MARKET CONTEXT BAR (full width, sticky top, 40px height)        │
│ ● MODERATE  SPY +0.42%  QQQ +0.67%  VIX 14.2  >200MA 64%     │
├──────────────────────────────────────────────────────────────────┤
│ BRIEFING (collapsible, 60-80px when open, 0 when collapsed)     │
│ "2 new overnight. NVDA 3% from pivot. Earnings alert: ONON 5d" │
│ [Review New] [Check Alerts] [↻ Refresh]                         │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│ ┌────────────────┐ ┌────────────────┐ ┌────────────────┐        │
│ │ WATCHLIST  (23) │ │ ON DECK    (8) │ │ ACTIONABLE (3) │        │
│ │ ▸ sorted by     │ │ ▸ sorted by    │ │ ▸ sorted by    │        │
│ │   score desc    │ │   distance %   │ │   urgency      │        │
│ ├────────────────┤ ├────────────────┤ ├────────────────┤        │
│ │ ╭────────────╮ │ │ ╭────────────╮│ │ ╭────────────╮ │        │
│ │ │ NVDA    61 │ │ │ │ META    72 ││ │ │ AEHR    85 │ │        │
│ │ │ Tech · 7/8 │ │ │ │ Plan ✓ 4% ││ │ │ 🔔 At pivot│ │        │
│ │ │ ▁▂▃▅▇ -8% │ │ │ │ ▁▃▅▇█ -4% ││ │ │ ▁▃▅▇█▇ 0% │ │        │
│ │ │  [→]  [✕]  │ │ │ │  [→]  [📝] ││ │ │  [▶ Trade] │ │        │
│ │ ╰────────────╯ │ │ ╰────────────╯│ │ ╰────────────╯ │        │
│ │ ╭────────────╮ │ │ ╭────────────╮│ │ ╭────────────╮ │        │
│ │ │ AAPL    57 │ │ │ │ CELH    68 ││ │ │ ONON    82 │ │        │
│ │ │ Tech · 7/8 │ │ │ │ Plan ✓ 7% ││ │ │ ⚠ Earn 5d  │ │        │
│ │ │ ▁▂▃▄▅ -12%│ │ │ │ ▁▂▄▅▇ -7% ││ │ │ ▁▃▅▇█ -2% │ │        │
│ │ │  [→]  [✕]  │ │ │ │  [→]  [📝] ││ │ │  [▶ Trade] │ │        │
│ │ ╰────────────╯ │ │ ╰────────────╯│ │ ╰────────────╯ │        │
│ │   ... scroll   │ │   ... scroll  │ │                 │        │
│ └────────────────┘ └────────────────┘ └────────────────┘        │
│                                                                  │
│ [+ Add Stock]                    pipeline stats: 23→8→3 (13%)   │
└──────────────────────────────────────────────────────────────────┘
```

### Page Layout (Tablet 768-1279px)

Three columns stack as tabs:
```
[Watchlist (23)] [On Deck (8)] [Actionable (3)]
─────────────────────────────────────────────
 Cards for the selected tab in a single column
```

### Page Layout (Mobile <768px)

Same tab view, cards full-width, detail panel is a full-screen modal.

### Candidate Card Anatomy

Each card is a compact, information-dense row. Three variants by stage:

**Watchlist Card (80px):**
```
╭──────────────────────────────────────────────╮
│  NVDA  61                     ▁▂▃▅▇ · -8%   │
│  Technology · SEPA 7/8 · 3d                  │
│  "Consolidating below $380 pivot, vol..."    │
│                          [Promote →] [✕]     │
╰──────────────────────────────────────────────╯
```
- Row 1: Symbol (bold), score (color-coded right-aligned), sparkline + distance-to-pivot
- Row 2: Sector, SEPA count, days in watchlist — all `--text-muted`
- Row 3: One-line agent explanation, truncated with ellipsis
- Row 4: Actions — right-aligned, subtle until hover

**On Deck Card (100px):**
```
╭──────────────────────────────────────────────╮
│  META  72                     ▁▃▅▇█ · -4%   │
│  VCP · SEPA 8/8 · Plan ✓ · 8d               │
│  Entry $540-545 · Stop $520 · R:R 2.8:1     │
│  "Tightening VCP, volume at 40% avg..."      │
│                      [Promote →] [Edit Plan] │
╰──────────────────────────────────────────────╯
```
- Adds: setup type badge, trade plan summary, R:R
- Plan indicator: ✓ if trade plan defined, ○ if not yet

**Actionable Card (120px):**
```
╭──────────────────────────────────────────────╮
│  AEHR  85  🔔                 ▁▃▅▇█▇ · 0%   │
│  BREAKOUT · SEPA 8/8 · Alert set · 2d       │
│  Entry $28.50 · Stop $26.80 · Target $33    │
│  31 shares · $883 risk (0.75%) · R:R 2.6:1  │
│  "At pivot, volume building. Breakout..."    │
│              [▶ Start Trade] [Edit] [Demote] │
╰──────────────────────────────────────────────╯
```
- Adds: position sizing, risk calculation, alert status
- Primary action: "Start Trade" → hands off to trade planning workflow

### Candidate Card Design Tokens

```
card-bg:          var(--bg-card)
card-border:      var(--border)          // default
card-border-sel:  var(--accent)          // selected
card-radius:      12px
card-padding:     12px
card-gap:         8px                    // between cards
symbol-font:      14px, weight 700
score-font:       14px, weight 700, tabular-nums
secondary-font:   11px, weight 400, --text-secondary
explanation-font: 11px, weight 400, --text-muted, line-clamp-1
sparkline-height: 24px
sparkline-width:  60px
action-btn:       10px, uppercase, --text-muted → --accent on hover
```

### Detail Panel (Right Side-Over, 640px)

Opens when clicking any card. Content adapts to which stage the stock is in.

```
┌────────────────────────────────────────────────────┐
│  NVDA  61  Technology · SEPA 7/8 · Watchlist  [✕]  │
│  $347.10 · RS 72 · Accum · Base 40/55 · 3 days    │
├────────────────────────────────────────────────────┤
│                                                    │
│  ┌──────────────────────────────────────────────┐  │
│  │          CANDLESTICK CHART (260px)           │  │
│  │   with 21 EMA, 50 SMA, 200 SMA overlays     │  │
│  │   + entry/stop/target lines if plan exists   │  │
│  │               [D] [W] [4H]                   │  │
│  └──────────────────────────────────────────────┘  │
│                                                    │
│  AGENT EXPLANATION                                 │
│  "NVDA scores 61. Strong SEPA template (7/8)     │
│   with price above all major MAs. Currently       │
│   consolidating 8% below the $380 pivot..."       │
│                                                    │
│  SEPA TEMPLATE                            7/8     │
│  ✅ Price > 150 SMA ($347 > $320)                 │
│  ✅ Price > 200 SMA ($347 > $290)                 │
│  ✅ 150 > 200 SMA ($320 > $290)                   │
│  ✅ 200 SMA trending up 4 months                  │
│  ✅ 50 > 150 & 200 ($338 > $320)                  │
│  ✅ Price > 50 SMA ($347 > $338)                   │
│  ✅ ≥25% above 52w low (+39%)                      │
│  ❌ Within 25% of 52w high (-12%)                  │
│                                                    │
│  TRADE PLAN  (editable if On Deck or Actionable)  │
│  Entry  [$375] - [$380]                           │
│  Stop   [$352]            -6.4%                   │
│  Target [$420]            +10.5%                  │
│  R:R    2.5 : 1                                   │
│  Size   31 shares · $11,780 · 47% of equity      │
│  Risk   $187.50 (0.75%)                           │
│                                                    │
│  SCORE BREAKDOWN                                  │
│  ██████████████░░░░░░  61/100                     │
│  MA align  18/20 │ RS 10/15 │ Vol 7/10 │ Trend 5/10│
│  + TV consensus 11/30 │ Fundamentals 10/15        │
│                                                    │
│  CATALYSTS                                        │
│  📊 Earnings: Dec 15 (44 days)                    │
│  📰 "NVDA new AI chip announcement" — 2d ago      │
│                                                    │
│  HISTORY                                          │
│  Added Nov 1 · Score: 52→57→61 over 3 days       │
│  Stage: Watchlist since Nov 1                     │
│                                                    │
│  ─────────────────────────────────────────────    │
│  [Promote to On Deck →]  [Reject ✕]  [Analyze 🔬]│
└────────────────────────────────────────────────────┘
```

### Empty States

**No candidates in Watchlist (first time / after refresh):**
```
╭──────────────────────────────────────╮
│                                      │
│         No candidates yet            │
│                                      │
│  Click "Refresh Watchlist" to run    │
│  the nightly scan and populate       │
│  your pipeline with SEPA-qualified   │
│  stocks.                             │
│                                      │
│  Or add a stock manually:            │
│  [+ Add Stock]                       │
│                                      │
╰──────────────────────────────────────╯
```

**No candidates On Deck:**
```
"Promote candidates from your Watchlist when
 their setup starts forming."
```

**No candidates Actionable:**
```
"Move stocks here when they're near entry.
 Set alerts and be ready to trade."
```

### Micro-Interactions

| Interaction | Behavior |
|-------------|----------|
| Card hover | Border brightens to `--border-focus`, subtle 1px lift |
| Card click | Selected state: accent left border (3px), opens detail panel |
| Promote click | Card slides out of current column, slides into next column with `animate-fade-up` |
| Reject click | Reason modal appears. On confirm, card fades out with `opacity 0` over 200ms |
| Score change | Number morphs with `animate-count-up` when score updates between scans |
| New candidate | Green dot badge on card for 24 hours after addition |
| Earnings warning | Orange `⚠` badge pulses with `animate-soft-pulse` when within 7 days |
| Alert active | Bell icon with `animate-soft-pulse` on Actionable cards with alerts |
| Sparkline | Static by default. On card hover, shows crosshair at last price |

---

## 6. What Exists and Is Reusable

| Component | Status | Reuse Plan |
|-----------|--------|------------|
| `scoring-engine.ts` | ✅ Working, 29 tests | Keep — powers base score + SEPA for all candidates |
| `universe-builder.ts` | ✅ Working | Keep — feeds nightly scan |
| `GET /api/market/regime` | ✅ Working | Keep — powers market context bar |
| `PriceChart` component | ✅ Working | Keep — used in detail panel |
| `SepaChecklist` component | ✅ Working | Keep — used in detail panel |
| `RegimeSidebar` component | ⚠️ Redesign | Becomes market context bar (horizontal, not sidebar) |
| `ScanHeroBanner` | ❌ Remove | Replaced by morning briefing card |
| `ActionQueueTabs` | ❌ Remove | Replaced by three-column board (lists ARE the tabs) |
| `SectorStrip` | ⚠️ Redesign | Moves into market context bar or detail panel |
| `MiniChartGrid` | ❌ Remove | Replaced by candidate cards with sparklines |
| `LiveScanProgress` | ⚠️ Simplify | "Refresh Watchlist" shows progress inline, not a full panel |
| Current `discover/page.tsx` | ❌ Full rewrite | New three-column board layout |
| `scan_results` table | ⚠️ Migrate | Data moves to new `discover_candidates` table |
| `scan_runs` table | ⚠️ Keep | Tracks nightly scan history, but not the primary UI driver |

---

## 5. What This Is NOT

- NOT a buy signal generator — a pipeline makes candidates, not trades
- NOT a replacement for chart reading — the trader still validates visually
- NOT a black-box confidence score — every number is explainable and reproducible
- NOT a real-time intraday scanner — swing trading operates on daily/weekly timeframes
- NOT autonomous — every trade requires explicit human approval through Altoguarda's execution workflow
