# Feature Spec: Discovery — Market Scanning & Opportunity Detection

**Status:** IMPLEMENTED (Phase 0-3)
**Date:** 2026-11-02
**PRD ID:** AR-F02 (Universe and Discovery)
**Related:** AR-F01 (Market Intelligence), AR-F03 (Strategy Evaluation), AR-F05 (Ranking)
**Decision Refs:** DEC-04 (Trading Universe), DEC-05 (Strategy: SEPA/VCP), DEC-06 (Risk Caps)

---

## 1. Purpose

Discovery is the **top-of-funnel** for every trade. It answers the swing trader's
daily question: *"What should I be looking at today?"*

A swing trader opens Discovery **before market open** to see the AI's overnight scan,
and **during market hours** to trigger on-demand scans. Nothing downstream (proposals,
orders, positions) happens without Discovery producing actionable candidates first.

---

## 2. Architecture — 4-Step Orchestrated Pipeline

Discovery uses a **deterministic-first, agent-enhanced** pipeline. Numeric scoring is
computed by code (same inputs → same outputs). The AI agent adds qualitative judgment
for qualified candidates only.

### Pipeline Flow

```
Step 1: REGIME ASSESSMENT          (1 agent call, cached 15 min)
  ├─ Agent calls detect_macro_regime + analyze_breadth + SPY/QQQ analysis
  ├─ Returns: RISK_ON | MODERATE | CAUTIOUS | OFF
  └─ RISK_OFF → immediate NO_TRADE, skip all remaining steps

Step 2: UNIVERSE + PRE-FILTER      (0 agent calls, ~5 seconds)
  ├─ Build universe: broker movers + most active + fallback (30-50 stocks)
  ├─ Fetch 252 daily bars per stock + SPY bars (batch, parallel)
  ├─ SEPA 8-point trend template check (deterministic)
  ├─ Disqualification filters: RSI>80, below falling 200 SMA, earnings <3d
  ├─ Compute base score 0-55 (MA alignment, RS, volume, trend)
  └─ Output: 10-20 qualified candidates with pre-computed data

Step 3: AGENT ENRICHMENT           (1 agent call per qualified stock, ~3-5 min)
  ├─ Agent receives pre-computed SEPA data, base score, RSI, RS
  ├─ Agent calls get_tv_analysis + get_fundamentals
  ├─ Agent classifies setup: VCP | PULLBACK | BREAKOUT | RS_LEADER
  ├─ Agent provides entry/stop/target with reasoning
  └─ Agent adds qualitative trend description, risk note, catalyst info

Step 4: POST-PROCESSING            (0 agent calls, deterministic)
  ├─ Composite score = base (0-55) + TV consensus (0-30) + fundamentals (0-15)
  ├─ Multi-scan bonus: +10% if stock appeared in multiple sources
  ├─ Action queue classification: ACTIONABLE | SETTING_UP | EARLY | EXTENDED | DAMAGED
  ├─ Volume signal: ACCUMULATION | DISTRIBUTION | NEUTRAL
  └─ Rank, persist to DB, push SSE events to UI
```

### What The Agent Does vs What Code Does

| Responsibility | Agent (LLM) | Code (Deterministic) |
|---------------|-------------|---------------------|
| Market regime | Interpret macro conditions | Cache result, gate scan |
| Universe generation | — | Broker API + fallback |
| SEPA template check | — | 8 boolean checks on bars |
| Disqualification | — | RSI, 200SMA, earnings |
| Base score (0-55) | — | MA alignment, RS, volume, trend |
| TradingView consensus | Call tool, read result | Map consensus → 0-30 points |
| Fundamentals | Call tool, interpret | Map growth → 0-15 points |
| Setup classification | Pattern recognition | — |
| Entry/stop/target | Support/resistance judgment | Compute R:R from levels |
| Action queue | — | Deterministic from score + distance |

---

## 3. Scoring System

### Base Score (0-55, deterministic from bars)

| Factor | Max | How Scored |
|--------|-----|------------|
| MA alignment | 20 | Price > 50 & 200 SMA = 20, > 200 only = 10, > 50 only = 5 |
| Relative strength vs SPY | 15 | 63-day RS ≥ 70 = 15, ≥ 50 = 10, ≥ 30 = 5 |
| Volume pattern | 10 | Up-day volume > avg and > down-day volume = 10 |
| Trend quality | 10 | Higher highs/lows over 50 days: 3+ ascending = 10 |

### Agent-Provided Score (0-45)

| Factor | Max | Source |
|--------|-----|--------|
| TradingView consensus | 30 | STRONG_BUY=30, BUY=22, NEUTRAL=10, SELL=3, STRONG_SELL=0 |
| Fundamental quality | 15 | EPS growth >20%=10, >0%=7. Revenue growth >10%=5, >0%=3 |

### Bonuses & Disqualifications

- **Multi-scan bonus**: Stocks from 2+ sources get +10% to composite score
- **Regime threshold**: CAUTIOUS → minimum score raised from 50 to 70
- **Disqualify (score→0)**: RSI>80, below falling 200 SMA, earnings within 3 days

---

## 4. Action Queue Classification

Candidates are grouped into action queues to answer "can I act on this NOW?"

| Queue | Criteria | Trader's Mindset |
|-------|----------|------------------|
| **ACTIONABLE** | Score ≥ 75, within 5% of pivot, volume ≥ 0.8x avg, no earnings blackout | "Look at this before market open" |
| **SETTING_UP** | Score ≥ 60, 5-15% below pivot, base forming | "Add to watchlist, check daily" |
| **EARLY_STAGE** | Score ≥ 50, uptrend intact, no clear entry yet | "Bookmark, revisit in 1-2 weeks" |
| **EXTENDED** | RSI > 70 or > 10% above pivot | "Missed it — wait for pullback" |
| **DAMAGED** | Below 50 SMA or failed breakout | "Thesis broken — remove" |

---

## 5. UI Specification

### Layout — Three-Zone Command Center

```
┌──────────┬──────────────────────────────────────────────────┐
│ LEFT     │ MAIN CONTENT                                     │
│ SIDEBAR  │                                                   │
│ (260px)  │ Header: "Discovery" + [Run Scan] button          │
│          │                                                   │
│ Regime   │ Scan Hero Banner (candidates, actionable, top)   │
│ Card     │                                                   │
│          │ [Actionable] [Setting Up] [Early] ← Queue tabs   │
│ Sector   │ [Table | Grid] ← View toggle                     │
│ Rotation │                                                   │
│          │ Results (table or mini-chart grid)                │
│ Scan     │                                                   │
│ Stats    │ Sector Concentration Strip                        │
│          │ Market Health Strip (breadth bars)                │
├──────────┴──────────────────────────────────────────────────┤
│ Candidate Detail Slide-Over (right, when selected)          │
│  - Candlestick chart with entry/stop/target lines           │
│  - SEPA 8-point checklist with pass/fail + values           │
│  - Trade geometry (target → entry → stop ladder)            │
│  - Key metrics grid + AI assessment                         │
│  - [Deep Analyze] [Draft Plan] [Watchlist] actions          │
└─────────────────────────────────────────────────────────────┘
```

### Components

| Component | File | Description |
|-----------|------|-------------|
| RegimeSidebar | `components/discovery/RegimeSidebar.tsx` | Regime badge with glow, SPY/QQQ/VIX/breadth, sector leaders/laggards, scan gate indicator |
| ScanHeroBanner | `components/discovery/ScanHeroBanner.tsx` | Results summary: candidate count, actionable count, top score, regime, duration |
| ActionQueueTabs | `components/discovery/ActionQueueTabs.tsx` | Filter pills with counts, color-coded per queue type |
| SectorStrip | `components/discovery/SectorStrip.tsx` | Sector concentration bars with > 40% warning |
| MiniChartGrid | `components/discovery/MiniChartGrid.tsx` | Card per candidate with mini chart, score, setup badge, hover actions |
| SepaChecklist | `components/discovery/SepaChecklist.tsx` | 8-point pass/fail with actual computed values |
| MarketHealthStrip | `components/discovery/MarketHealthStrip.tsx` | Breadth bars (>200MA, >50MA), VIX, sector participation |
| ResultsTable | (inline in page) | Sortable table with queue badges, score bars, inline actions |
| CandidateDetailPanel | (inline in page) | Slide-over with chart, SEPA, geometry, metrics, actions |
| LiveScanProgress | (inline in page) | Real-time scan progress with stock chips, tool calls, timer |

---

## 6. Data Architecture

### Services

| Service | File | Purpose |
|---------|------|---------|
| Scoring Engine | `lib/services/scoring-engine.ts` | SEPA checks, disqualification, base score, composite score, action queue, volume signal |
| Universe Builder | `lib/services/universe-builder.ts` | Multi-source candidate universe from broker API |
| Discovery Service | `lib/services/discovery-service.ts` | Scan run + candidate CRUD with all new fields |

### API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/market/regime` | GET | Market regime assessment (agent + cache) |
| `/api/discover/scan` | POST | Trigger 4-step scan pipeline |
| `/api/discover/scan` | DELETE | Cancel running scan |
| `/api/discover/scan/stream` | GET(SSE) | Real-time scan progress events |
| `/api/discover` | GET | Latest scan run + candidates |
| `/api/discover` | POST | Submit scan results (agent writeback) |

### Database Schema

**scan_runs:** scanId, status, regime, regimeData, candidateCount, qualifiedCount,
universeSize, noTradeReason, triggeredBy, scanDurationMs, startedAt, completedAt

**scan_results:** id, scanId, symbol, companyName, score, rank, setupType, currentPrice,
entryZone, stopArea, targetArea, rewardToRisk, volumeSignal, relativeStrength, sector,
earningsDays, scansMatched, riskNote, trendStatus, **actionQueue**, **baseScore**,
**sepaPassCount**, **pivotPrice**, **distanceToPivot**, **setupReasoning**, dataTimestamp

---

## 7. Test Coverage

29 unit tests in `__tests__/scoring-engine.test.ts`:
- SEPA template: insufficient data, uptrend pass, downtrend fail, determinism
- Disqualification: RSI, earnings, 200 SMA, clean pass
- TV consensus mapping: all 5 levels + undefined + case insensitivity
- Fundamental points: strong growth, negative, undefined
- Composite score: sum, cap at 100, multi-scan bonus, floor at 0
- Action queue: all 5 classifications
- Volume signal: insufficient data, flat volume
- Determinism guarantee: identical results on repeated runs

---

## 8. Acceptance Criteria

### Must Pass (Implemented ✅)

- [x] User clicks "Run Scan" → regime gate checks first, RISK_OFF blocks scan
- [x] Pre-filter: SEPA template + disqualification filters computed deterministically
- [x] Base score (0-55) is identical across repeated runs with same data
- [x] Agent enrichment only runs on qualified candidates (not raw universe)
- [x] Composite score = deterministic base + agent-provided TV + fundamentals
- [x] Candidates grouped into action queues (ACTIONABLE through DAMAGED)
- [x] Results table shows queue badges, setup types, score bars, sector
- [x] Mini-chart grid view available as alternative to table
- [x] Regime sidebar shows badge, SPY/QQQ/VIX/breadth, sector rotation
- [x] Candidate detail panel includes candlestick chart with entry/stop/target lines
- [x] SEPA 8-point checklist with pass/fail indicators
- [x] Sector concentration strip with > 40% warning
- [x] Market health strip with breadth bars
- [x] If agent fails, scan still has base scores from deterministic pre-filter
- [x] SSE streaming shows real-time progress during scan

### Remaining (Phase 4-5)

- [ ] Watchlist: "Add to Watchlist" actually persists (POST endpoint)
- [ ] Scan history: view past scans, compare candidates across scans
- [ ] Cross-scan tracking: "NVDA in 3 of last 5 scans, score trending up"
- [ ] Pre-market cron: auto-scan at 8:15 AM ET on market days
- [ ] Parallel scan batching: 3-5 stocks at a time (reduce 5 min → 2 min)
- [ ] MCP response caching in Redis (15-min TTL)
- [ ] Redis pub/sub for scan event bus (replace in-memory globalThis)

---

## 9. Risk & Constraints

| Risk | Mitigation |
|------|-----------|
| MCP tools slow or rate-limited | Cache responses; batch requests; 45s per-stock timeout |
| Agent hallucinating | Scoring is deterministic; agent adds qualitative only |
| Broker API sparse (weekends) | Fallback universe of 24 liquid stocks |
| Agent fails to POST results | Base scores from pre-filter still available |
| Regime assessment unavailable | Fallback to MODERATE; scan proceeds with standard thresholds |
| Weekend scans with stale data | Soft warning "Data from Friday close" |

---

## 10. Non-Goals (V1)

- Real-time streaming quotes on Discovery page
- Options flow / dark pool data
- Custom screener builder (user-defined filters)
- Social sentiment integration
- Backtesting scan criteria against historical data
- Live candlestick charts in the mini-chart grid (uses placeholder; full chart in detail panel)
