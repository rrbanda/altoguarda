# Feature Spec: Discovery — Swing Trade Candidate Pipeline

**Status:** REDESIGN IN PROGRESS
**Date:** 2026-11-02
**PRD ID:** AR-F02 (Universe and Discovery)
**Decision Refs:** DEC-04 (Trading Universe), DEC-05 (Strategy: SEPA/VCP), DEC-06 (Risk Caps)

---

## 1. What Problem Does This Solve?

A swing trader needs to answer: **"Which stocks should I be watching, and when should I act?"**

Today, the Discovery page runs a scan, shows a list, and that's it. But scanning is only 10% of the work.
The other 90% is:

- **Rejecting** most candidates (professional screening is mostly rejection)
- **Watching** the survivors over days/weeks as setups develop
- **Planning** exact entry, stop, target, and position size BEFORE the trigger fires
- **Getting alerted** when price reaches the planned entry level
- **Executing** only when the planned trigger appears — during the session, no thinking
- **Reviewing** which setups worked and which didn't

> *"Most of my work is done the night before, so when the market opens, I already know the stocks I'm interested in and at what price levels."* — Mark Minervini

The Discovery feature must mirror this workflow: **scan after close → review → plan → alert → execute.**

---

## 2. The Three-List Model (Minervini Workflow)

Instead of a flat ranked list, Discovery organizes candidates into three progressive lists:

### List 1: WATCHLIST (20-50 stocks)
**What:** Stocks that pass SEPA template and basic quality filters.
**How they get here:** Automatic nightly scan + manual additions.
**What the trader does:** Reviews charts at a glance, rejects weak ones, watches the rest.
**Lifespan:** Stocks stay until the setup either develops (promote) or breaks down (remove).

### List 2: ON DECK (5-15 stocks)
**What:** Watchlist stocks where the setup is forming. Approaching a defined entry point.
**How they get here:** Trader promotes from Watchlist, or the system auto-promotes when a stock gets within 10% of its pivot.
**What the trader does:** Defines a preliminary trade plan (entry zone, stop, target).
**Lifespan:** Until entry triggers (promote to Actionable) or setup fails (demote back).

### List 3: ACTIONABLE (1-5 stocks)
**What:** Stocks at or near the entry point with a complete trade plan.
**How they get here:** Trader promotes from On Deck when the entry is imminent.
**What the trader does:** Sets a price alert. When alert fires, executes the pre-planned trade.
**Lifespan:** Until executed, expired, or setup invalidated.

**The flow:**
```
Evening Scan → WATCHLIST (50 stocks, auto-populated)
                   ↓ trader reviews, rejects ~35
              ON DECK (15 stocks, setup forming)
                   ↓ trader plans entry/stop/target
              ACTIONABLE (3-5 stocks, ready to trade)
                   ↓ alert fires at entry level
              EXECUTE (human approves → order submitted)
```

---

## 3. Three Layers: Backend, Agent, UI

### 3.1 Backend Layer (Deterministic — same inputs → same outputs)

**Nightly Scan Pipeline (runs after market close, ~4:30 PM ET):**

| Step | What | How | Output |
|------|------|-----|--------|
| 1 | Build universe | Broker movers + most active + existing watchlist + previous scan re-checks | 40-60 raw symbols |
| 2 | Fetch bars | 252 daily bars per stock + SPY (for RS calculation) | OHLCV data |
| 3 | SEPA template | 8-point trend template check (deterministic) | Pass/Fail per criterion |
| 4 | Disqualification | RSI > 80, below falling 200 SMA, earnings within 3 days | Reject list with reasons |
| 5 | Base score | MA alignment (0-20), RS vs SPY (0-15), volume (0-10), trend (0-10) | 0-55 per stock |
| 6 | Pivot detection | Find resistance level / breakout point from recent price structure | Pivot price + distance |

**Real-Time Monitoring (during market hours):**

| What | How | Output |
|------|-----|--------|
| Price vs entry level | Compare current price to each Actionable stock's planned entry | Fire alert when within 1% |
| Stop breach | Compare current price to each position's stop level | Fire alert on breach |
| Setup invalidation | Daily check: did SEPA template break? Did RS decline significantly? | Auto-demote or flag |
| New candidates | Intraday scan for breakouts, gap-ups, unusual volume | Add to Watchlist |

**Risk Calculation (per candidate):**

| Input | Calculation | Output |
|-------|-------------|--------|
| Account equity | From broker API | $25,000 |
| Per-trade risk | Regime-based: RISK_ON=0.75%, CAUTIOUS=0.25% | $187.50 |
| Stop distance | Entry price − Stop price | $6.00 |
| Position size | Per-trade risk ÷ Stop distance | 31 shares |
| Position value | Shares × Entry price | $5,580 |
| Concentration check | Position value ÷ Equity | 22.3% (< 25% limit ✓) |

### 3.2 Agent Layer (AI — interpretation, explanation, learning)

The agent does FIVE specific jobs — no more, no less:

**Job 1: Candidate Explanation (per stock, during scan)**
```
"NVDA scores 61/100. Strong SEPA template (7/8) with price above all major MAs.
Currently 8% below its pivot at $380. Volume has been declining for 2 weeks,
suggesting supply is drying up. RS vs SPY is 72 (above average). The base
started 6 weeks ago after a 28% uptrend. Watch for: volume contraction to
complete, then a move above $380 on above-average volume."
```
This is NOT a "buy" signal. It's context that helps the trader decide whether to keep or reject this candidate.

**Job 2: Morning Briefing (daily, before market open)**
```
"Good morning. Market regime: MODERATE (SPY -0.3%, VIX 18.2, breadth 56%).
- 2 new stocks added to your watchlist overnight: CRWD (score 68, VCP forming), PANW (score 63, pullback to 50 SMA)
- 3 stocks approaching entry: NVDA is now 3% from pivot, AEHR volume dried up further, META at 21 EMA support
- 1 alert: ONON earnings in 5 days — consider removing from On Deck
- 1 position update: Your AMD stop at $145 held yesterday's pullback, trend intact"
```

**Job 3: Deep Analysis (on demand, per stock)**
The existing 6-phase multi-perspective analysis pipeline. Runs when the trader clicks "Deep Analyze" on a specific candidate.

**Job 4: Trade Plan Generation (on demand, per stock)**
When the trader wants to plan a trade, the agent:
- Analyzes the chart structure to suggest entry, stop, target levels
- Calculates position size from the trader's risk rules
- Checks for upcoming catalysts (earnings, ex-div)
- Drafts a complete trade plan for human review

**Job 5: Learning Loop (after each trade closes)**
- Generates a reflection: what worked, what didn't
- Tracks which scan setups (VCP, pullback, breakout) have positive expectancy
- Feeds back into future candidate explanations

### 3.3 UI/UX Layer

**Primary View: Three-Column Board**
```
┌─────────────────┬──────────────────┬──────────────────┐
│  WATCHLIST (23)  │   ON DECK (8)    │  ACTIONABLE (3)  │
│                  │                  │                  │
│  NVDA    61  7/8 │  META   72 📊   │  AEHR  85 🎯    │
│  AAPL    57  7/8 │  CELH   68 📊   │  ONON  82 🎯    │
│  AMD     54  6/8 │  CRWD   65      │  SMCI  78 🎯    │
│  MSFT    52  6/8 │  PANW   63      │                  │
│  ...18 more      │  ...4 more      │                  │
│                  │                  │                  │
│ [+ Add stock]    │                  │                  │
├─────────────────┴──────────────────┴──────────────────┤
│  📋 MORNING BRIEFING                                   │
│  "2 new stocks overnight. NVDA now 3% from pivot..."   │
├─────────────────────────────────────────────────────────┤
│  📊 MARKET CONTEXT: MODERATE · SPY -0.3% · VIX 18.2   │
└─────────────────────────────────────────────────────────┘
```

**Each Candidate Card shows:**
- Symbol + company name
- Score (with color) + SEPA pass count
- One-line plain-English reason (from agent)
- Mini chart (5-day sparkline showing recent price action)
- Distance to pivot (% away from entry point)
- Volume signal (accumulation/distribution/neutral)
- Days in watchlist (shows momentum building over time)

**Card Actions:**
- **Promote →** Move to next list (Watchlist → On Deck → Actionable)
- **Reject ✕** Remove with reason (extended, weak setup, earnings risk, etc.)
- **Plan 📝** Open trade plan editor (entry, stop, target, size)
- **Analyze 🔬** Run deep analysis
- **Alert 🔔** Set price alert at a specific level

**Candidate Detail Panel (when clicking a card):**
- Full candlestick chart with MAs and price lines
- SEPA 8-point checklist with actual values
- Agent's plain-English explanation
- Trade plan (if defined): entry, stop, target, R:R, position size
- Catalysts timeline: earnings date, ex-div, recent news
- History: "In watchlist for 5 days, score trend: 52→57→61"
- Risk check: "At current entry, risk is $187.50 (0.75% of $25K equity)"

**Morning Briefing Card (top of page, before market open):**
- Agent's daily summary: new candidates, approaching entries, warnings
- Market regime badge with context
- Quick action buttons: "Review new candidates", "Check alerts", "See positions"

**Scan Results View (after nightly scan completes):**
- Shows as ADDITIONS to the watchlist, not a separate view
- "12 new candidates added to your watchlist" with green badges
- "5 candidates removed (setup broke down)" with reasons
- "3 candidates promoted to On Deck (approaching entry)"
- Net change view: what's new, what's gone, what moved

---

## 4. What Changes From Current Implementation

### Keep (working correctly):
- Scoring engine (`scoring-engine.ts`) — deterministic, tested
- Universe builder (`universe-builder.ts`) — multi-source
- SEPA template checker — 8-point pass/fail
- Regime endpoint (`/api/market/regime`) — agent-based with cache
- PriceChart component — TradingView candlestick
- SepaChecklist component — pass/fail display
- SSE streaming infrastructure — scan progress events

### Add:
- Three-list data model (Watchlist / On Deck / Actionable)
- Candidate state machine: promote, demote, reject with reasons
- Trade plan per candidate: entry, stop, target, position size
- Price alert system integrated with candidates
- Position size calculation from account equity + risk rules
- Morning briefing endpoint (agent generates daily summary)
- Candidate history (days in watchlist, score trend over time)
- Nightly scan as the PRIMARY scan (not on-demand "Run Scan")
- Plain-English explanation per candidate (from agent)

### Rethink:
- "Run Scan" button → becomes "Refresh Watchlist" (re-runs nightly scan logic)
- Flat ranked results table → three-column board with card-based candidates
- Action queue badges → replaced by which list the stock is in
- MiniChartGrid → each card has a sparkline, not a full mini chart
- Candidate detail panel → includes trade plan, position sizing, catalyst timeline

### Remove:
- The concept of a "scan" as a one-time event with a start/end
- Auto-dismissing scan panels and timing hacks
- "NONE" setup type (agent either classifies or says "awaiting analysis")
- Score as the primary sorting mechanism (distance-to-entry matters more for Actionable list)

---

## 5. Acceptance Criteria

### Must Have (MVP of redesign):
- [ ] Three-list board layout visible on Discovery page
- [ ] Nightly scan auto-populates Watchlist with SEPA-passing candidates
- [ ] Each candidate shows one-line plain-English explanation from agent
- [ ] Trader can promote candidate from Watchlist → On Deck → Actionable
- [ ] Trader can reject candidate with a reason
- [ ] Trade plan editor: entry, stop, target → auto-calculates R:R and position size
- [ ] Candidate detail panel includes chart + SEPA + explanation + trade plan
- [ ] Morning briefing card shows agent's daily summary
- [ ] Score is explained in plain English, not just a number

### Should Have:
- [ ] Price alerts on Actionable candidates
- [ ] Candidate history (days in list, score trend)
- [ ] Scan results shown as changes to watchlist (additions, removals, promotions)
- [ ] Position size calculation from live account equity
- [ ] Setup type historical performance ("VCP setups have 62% win rate over 143 trades")

### Nice to Have:
- [ ] Drag-and-drop between lists
- [ ] Mobile-optimized card view
- [ ] Push notifications for price alerts
- [ ] Auto-promote when stock reaches within 3% of pivot
- [ ] Learning loop: post-trade reflections feed back into scan quality

---

## 6. What This Is NOT

- NOT a buy signal generator (a scanner makes candidates, not trades)
- NOT a replacement for chart reading (the trader still validates visually)
- NOT a black-box confidence score (every number is explainable and reproducible)
- NOT a real-time day-trading scanner (swing trading is days-to-weeks, not minutes)
- NOT autonomous (every trade requires explicit human approval)

> *"A scanner flag is tradeable only once the chart gives a usable entry and
> invalidation story."* — Swing Edge

> *"If you cannot state where the idea is wrong in a single sentence, the
> candidate is not ready — reject it and move on."*
