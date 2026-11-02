# Feature Spec: Discovery — Market Scanning & Opportunity Detection

**Status:** DRAFT  
**Date:** 2026-11-01  
**PRD ID:** AR-F02 (Universe and Discovery)  
**Related:** AR-F01 (Market Intelligence), AR-F03 (Strategy Evaluation), AR-F05 (Ranking)  
**Skills:** `scan-market`, `evaluate-setup`, `assess-market-regime`, `analyze-catalysts`  
**Decision Refs:** DEC-04 (Trading Universe), DEC-05 (Strategy: SEPA/VCP), DEC-06 (Risk Caps)

---

## 1. Purpose

Discovery is the **top-of-funnel** for every trade. It answers the swing trader's
daily question: *"What should I be looking at today?"*

A swing trader using Altoguarda opens the Discovery page **before market open**
to see what the AI agent found overnight, and **during market hours** to trigger
on-demand scans when conditions change. Nothing downstream (proposals, orders,
positions) happens without Discovery producing actionable candidates first.

---

## 2. User Workflow by Mode

### 2.1 Paper Mode (Current Phase)

Paper mode is about **validating the system works** — proving the scan→evaluate→propose
→execute pipeline produces real results against live market data.

| Time | Action | What Discovery Does |
|------|--------|---------------------|
| **Pre-market (8:15 AM ET)** | Cron triggers `pre-market-scan` | Agent runs `assess-market-regime` → `scan-market` → POSTs candidates to dashboard |
| **Market open (9:30 AM)** | User opens Discovery page | Sees today's scan results: regime context, scored candidates, setup types |
| **During market hours** | User clicks "Run Scan" | On-demand scan: broker provides universe (movers + active), agent analyzes with MCP tools |
| **User finds candidate** | Clicks "Deep Analyze" | Triggers `multi-perspective-analysis` on that symbol → navigates to Analysis page |
| **User likes candidate** | Clicks "Add to Watchlist" | Adds symbol with entry zone + alert threshold → watchlist-alerts cron monitors it |
| **User wants to trade** | Clicks "Draft Plan" | Navigates to chat with pre-filled prompt → agent runs `evaluate-setup` + `draft-trade-plan` |

### 2.2 Live Mode (Future Phase)

Same workflow with stricter gates:
- Regime RISK_OFF → scan still runs but candidates are display-only (no "Draft Plan" action)
- All candidates show earnings proximity warning if within 5 days
- Scan data quality must be PASS (not DEGRADED/STALE) — reject if quotes are >15 min old
- Position concentration check: candidates in sectors where portfolio is >20% weighted show ⚠️

---

## 3. Data Architecture

### 3.1 Data Sources (What Exists and Works)

| Source | Data Type | Reliability | Used By |
|--------|-----------|-------------|---------|
| **Broker API (Alpaca)** | Market movers (top 20 gainers/losers), most active stocks, quotes, historical bars | ✅ Reliable | Universe generation |
| **momentum-mcp** | `get_tv_analysis` (TradingView 26-indicator consensus), `get_fundamentals`, `get_historical_data`, `analyze_technicals`, `detect_macro_regime`, `analyze_breadth` | ✅ Reliable | Candidate scoring, regime assessment |
| **momentum-mcp** | `screen_vcp`, `scan_screen`, `scan_relative_strength_leaders`, `screen_pead`, `screen_canslim` | ❌ **Unverified — may not exist** | Bulk screening (CANNOT rely on these) |
| **Broker API** | `getMarketClock`, `getMarketCalendar` | ✅ Reliable | Market hours check |

### 3.2 Data Flow

```
                                  ┌───────────────────────┐
                                  │   Cron (8:15 AM ET)   │
                                  │  pre-market-scan job  │
                                  └──────────┬────────────┘
                                             │
    ┌────────────────────────────────────────┼───── User clicks "Run Scan"
    │                                        │
    ▼                                        ▼
┌────────────────────────────────────────────────────────┐
│              POST /api/discover/scan                    │
│                                                        │
│  1. Check market hours (soft gate — warn if closed)    │
│  2. Fetch universe from broker API:                    │
│     • getMarketMovers (top 20 gainers + 5 losers)     │
│     • getMostActiveStocks (top 20 by volume)           │
│     • Fallback: 24 liquid blue-chip stocks             │
│  3. Create scan_run record (status: RUNNING)           │
│  4. Send universe + prompt to Hermes agent             │
└────────────────────┬───────────────────────────────────┘
                     │ fire-and-forget
                     ▼
┌────────────────────────────────────────────────────────┐
│                  Hermes Agent                          │
│                                                        │
│  For each candidate stock:                             │
│  1. get_tv_analysis → TradingView consensus            │
│  2. get_fundamentals → P/E, market cap, sector         │
│  3. get_historical_data → 60-day daily bars            │
│  4. Score using criteria (TV signal, MA alignment,     │
│     RS vs SPY, volume, earnings growth, trend)         │
│  5. Classify setup: VCP / PULLBACK / BREAKOUT / RS     │
│  6. Determine entry/stop/target levels                 │
│                                                        │
│  POST results to /api/discover                         │
└────────────────────┬───────────────────────────────────┘
                     │
                     ▼
┌────────────────────────────────────────────────────────┐
│              POST /api/discover                         │
│                                                        │
│  1. Validate payload (status, candidates, scores)      │
│  2. Complete the RUNNING scan_run record               │
│  3. Insert scan_results rows                           │
│  4. UI polls GET /api/discover → shows results         │
└────────────────────────────────────────────────────────┘
```

### 3.3 Scoring System

Each candidate scored 0-100 based on quantifiable signals:

| Factor | Weight | Source | How Scored |
|--------|--------|--------|------------|
| TradingView consensus | 30% | `get_tv_analysis` | STRONG_BUY=30, BUY=22, NEUTRAL=10, SELL=0 |
| Moving average alignment | 20% | `get_historical_data` | Price > 50 & 200 SMA = 20, > 200 only = 10, below both = 0 |
| Relative strength vs SPY | 15% | `get_historical_data` | 3-month RS > 0 = 15, RS > market = 10 |
| Earnings/fundamental quality | 15% | `get_fundamentals` | Positive EPS growth = 15, flat = 7, negative = 0 |
| Volume pattern | 10% | `get_historical_data` | Above-avg volume on up days = 10 (accumulation signal) |
| Trend quality | 10% | `analyze_technicals` | Clean higher-highs/lows = 10, mixed = 5, downtrend = 0 |

**Multi-scan bonus:** Stocks appearing in both movers AND most-active lists get +10 bonus.

**Disqualification (score → 0):**
- TradingView STRONG_SELL
- Price below 200 SMA and falling
- RSI > 80 (overbought)
- Earnings within 3 trading days

---

## 4. UI Specification

### 4.1 Page Layout (Desktop)

```
┌─────────────────────────────────────────────────────────────────┐
│  Discovery              Last scan: 9:18 AM ET        [Run Scan]│
├─────────────┬───────────────────────────────────────────────────┤
│ REGIME      │  SCAN RESULTS TABLE                               │
│ ┌─────────┐ │  ┌──┬────────┬───────┬─────┬───────┬────┬─────┐  │
│ │ 🟢 RISK │ │  │# │Symbol  │Setup  │Score│Price  │R:R │Vol  │  │
│ │   ON    │ │  ├──┼────────┼───────┼─────┼───────┼────┼─────┤  │
│ │         │ │  │1 │NVDA    │VCP    │ 87  │$145.20│3.2 │Accum│  │
│ │ SPY +0.4│ │  │2 │AAPL    │Pullbk │ 82  │$198.50│2.5 │Neut │  │
│ │ QQQ +0.6│ │  │3 │META    │Breakout│ 78 │$580.10│2.1 │Accum│  │
│ │ VIX 13.2│ │  │..│........│.......│ ... │.......│....│.....│  │
│ └─────────┘ │  └──┴────────┴───────┴─────┴───────┴────┴─────┘  │
│             │                                                   │
│ SCAN META   │  Actions: [Analyze] [Watch] [Plan] per row       │
│ 32 analyzed │                                                   │
│ 8 qualified │  ERROR/STATUS BANNERS                             │
│ 3 strategies│  • "Market closed" (soft warning, not blocking)   │
│             │  • "Scan failed" (agent error)                    │
│             │  • "No Trade" (no candidates passed filters)      │
└─────────────┴───────────────────────────────────────────────────┘
```

### 4.2 Page States

| State | Condition | What User Sees |
|-------|-----------|----------------|
| **Empty** | No scan ever run | Welcome card: "Ready to discover opportunities" + [Run First Scan] |
| **Scanning (live)** | scan_run.status = RUNNING, SSE stream active | **Live progress panel** — see §4.5 below |
| **Results** | scan_run.status = COMPLETED, candidates > 0 | Full table + regime sidebar + summary cards |
| **No Trade** | scan_run.status = NO_TRADE | Yellow banner: reason + regime context |
| **Failed** | scan_run.status = FAILED | Red banner: error message + [Retry] |
| **Stale** | scan_run age > 10 min AND status = RUNNING | Auto-expired to FAILED: "Scan timed out" |
| **Market Closed** | Broker API returns no movers | Warning banner: "Market closed" (still shows last results) |

### 4.3 Regime Context Sidebar

Always visible. Shows:
- Regime badge: RISK_ON (green), MODERATE (yellow), CAUTIOUS (orange), OFF (red)
- Index performance: SPY, QQQ change %
- VIX level
- Breadth: % stocks above 200 SMA
- Last updated timestamp

**Data source:** `GET /api/market/regime` (calls `detect_macro_regime` via momentum-mcp,
or cached from morning briefing).

### 4.4 Candidate Actions

| Action | Behavior | Destination |
|--------|----------|-------------|
| **Analyze** | Triggers `multi-perspective-analysis` for the symbol | `/analysis?symbol=X` |
| **Watch** | Adds to watchlist with entry zone from scan | `/watchlist` |
| **Plan** | Opens chat with pre-filled "Draft trade plan for X" | `/chat?prompt=...` |

### 4.5 Live Scan Progress Panel

When a scan is running, the generic "Agent is scanning…" spinner is replaced
by a **real-time progress panel** powered by SSE streaming from the Hermes agent.

**Architecture:** `POST /api/discover/scan` → Hermes stream (parsed server-side)
→ shared event bus (`scan-events.ts`) → `GET /api/discover/scan/stream?scanId=X`
(SSE) → `useScanStream` hook → `LiveScanProgress` component.

**What the user sees:**

```
┌──────────────────────────────────────────────────────────────────┐
│ ◌  Scanning 23 candidates · NVDA                  62%          │
│    14/23 analyzed · 2:18 elapsed                                │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░                │
│                                                                  │
│ 🔧 tv analysis · TradingView daily consensus for NVDA           │
│    Analyzing NVDA technicals — RSI 58, above 50 & 200 SMA...    │
│                                                                  │
│ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐      │
│ │AAPL │ │MSFT │ │NVDA │ │GOOGL│ │AMZN │ │META │ │TSLA │ ...  │
│ │  ✓  │ │  ✓  │ │  ◌  │ │     │ │     │ │     │ │     │      │
│ │+1.2%│ │+0.8%│ │ ██  │ │-0.3%│ │+0.5%│ │+2.1%│ │-1.4%│      │
│ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘      │
└──────────────────────────────────────────────────────────────────┘
```

**Per-stock chip states:**
- **Pending** (dimmed): Not yet analyzed, shows change % if available
- **Analyzing** (accent ring, spinner): Currently being processed by the agent
- **Done** (green ✓): Analysis complete

**Event types:**
| SSE Event | Data | UI Update |
|-----------|------|-----------|
| `scan.started` | `{candidateCount, candidates[]}` | Renders the stock chip grid with all symbols |
| `scan.analyzing` | `{symbol, progress, total}` | Highlights the current stock, updates progress bar |
| `scan.tool` | `{tool, label, symbol}` | Shows current tool call (e.g. "tv analysis · TradingView daily") |
| `scan.writing` | `{text, symbol}` | Shows agent's reasoning snippet |
| `scan.complete` | `{analyzed, total}` | Marks all done, triggers SWR refresh to load final results |
| `scan.error` | `{message}` | Shows error banner |

---

## 5. Implementation Audit

### 5.1 What Exists (Current State)

| Component | File | Status | Issues |
|-----------|------|--------|--------|
| **Discover page UI** | `web/src/app/(dashboard)/discover/page.tsx` | ✅ Built | Desktop table + mobile cards, score bars, setup badges, action buttons, **live scan progress panel** |
| **Discovery hook** | `web/src/lib/hooks/use-discovery.ts` | ✅ Built | SWR with 10s polling, scan trigger mutation |
| **Scan stream hook** | `web/src/lib/hooks/use-scan-stream.ts` | ✅ Built | EventSource + useReducer for real-time scan progress |
| **GET /api/discover** | `web/src/app/api/discover/route.ts` | ✅ Fixed | Auto-expires stale RUNNING scans (10 min timeout) |
| **POST /api/discover** | `web/src/app/api/discover/route.ts` | ✅ Built | Validates payload, inserts candidates, completes RUNNING record |
| **POST /api/discover/scan** | `web/src/app/api/discover/scan/route.ts` | ✅ Rewritten | Pre-fetches universe from broker API, streams from Hermes, pushes scan events |
| **GET /api/discover/scan/stream** | `web/src/app/api/discover/scan/stream/route.ts` | ✅ Built | SSE endpoint for live scan progress |
| **Scan event bus** | `web/src/lib/scan-events.ts` | ✅ Built | Shared globalThis bus for scan streaming (mirrors analysis-events.ts) |
| **Discovery service** | `web/src/lib/services/discovery-service.ts` | ✅ Fixed | CRUD + `failScanRun()` + `submitScanResults` reuses RUNNING record |
| **DB schema** | `web/src/db/schema.ts` | ✅ Built | `scan_runs` + `scan_results` tables with all needed columns |
| **scan-market skill** | `product-skills/common/scan-market/SKILL.md` | ⚠️ Spec only | References tools that may not exist; scan trigger now bypasses this by pre-fetching universe |
| **dashboard-discovery skill** | `product-skills/dashboard/dashboard-discovery/SKILL.md` | ⚠️ Spec only | Describes ideal UI — regime sidebar and candidate detail card still missing |
| **Regime assessment** | None on dashboard | ❌ Missing | No regime sidebar, no `/api/market/regime` endpoint |
| **Cron: pre-market-scan** | `agent/hermes-config.yaml` | ⚠️ Config exists | Cron is defined but may not be registered |

### 5.2 Root Cause Analysis — Why Discovery Doesn't Work

| # | Problem | Root Cause | Severity |
|---|---------|-----------|----------|
| **D1** | Scan always returns NO_TRADE | Scan prompt relies on bulk MCP screening tools (`screen_vcp`, `scan_screen`) that don't exist in momentum-mcp | 🔴 Critical |
| **D2** | Stale RUNNING records block UI | Agent fails/times out but scan_run stays RUNNING forever; UI shows endless "Scanning" | 🔴 Critical |
| **D3** | No candidate universe | Without bulk screening tools, the agent has nothing to analyze — it can't generate a stock list from scratch | 🔴 Critical |
| **D4** | No regime context | Dashboard doesn't show market regime — user has no context for whether candidates are actionable | 🟡 Important |
| **D5** | No candidate detail view | Clicking a candidate shows nothing — no chart, no SEPA checklist, no catalyst info | 🟡 Important |
| **D6** | ~~No streaming progress~~ | ~~Unlike Analysis, scan shows no progress — user waits blindly~~ **FIXED**: Live progress panel with per-stock chips, tool calls, progress bar | ✅ Fixed |
| **D7** | Market-hours handling | Scanning on weekends with stale data produces misleading NO_TRADE results | 🟡 Important |
| **D8** | Cron not registered | Pre-market scan cron exists in config but isn't active — no automated daily scans | 🟡 Important |
| **D9** | No scan history | User can't see previous scan results — only the latest scan | 🟢 Minor |

### 5.3 What Was Fixed in This Session

| Fix | Problem | Commit |
|-----|---------|--------|
| Shared event bus for analysis streaming | Analysis phases not highlighting | `275eafc` |
| Correct Hermes tool event format | Tool events not detected | `275eafc` |
| Market-hours check + stale RUNNING cleanup | D2, D7 | `9b63303` |
| Pre-fetch universe from broker API | D1, D3 | `b32c34a` |
| Fallback universe (24 blue-chip stocks) | D3 (weekend fallback) | `b32c34a` |
| Auto-expire stale RUNNING scans in GET | D2 | Done (this session) |
| SSE scan event bus + stream endpoint | D6 | Done (this session) |
| `useScanStream` hook + `LiveScanProgress` panel | D6 | Done (this session) |

---

## 6. Implementation Plan — Enterprise-Grade Discovery

### Phase 1: Core Scan Pipeline (Make it work) — Priority 🔴

**Goal:** User clicks "Run Scan" → sees scored candidates within 3-5 minutes.

| # | Task | Effort | Depends On |
|---|------|--------|------------|
| 1.1 | ✅ Pre-fetch universe from broker API (movers + active + fallback) | Done | — |
| 1.2 | ✅ Auto-expire stale RUNNING scans (10 min timeout) | Done | — |
| 1.3 | ✅ Fix `submitScanResults` to complete existing RUNNING record | Done | — |
| 1.4 | ✅ Fire-and-forget error handling marks scan FAILED | Done | — |
| 1.5 | Verify agent actually calls `get_tv_analysis` + `get_fundamentals` for each candidate and POSTs results back | 1 hr | 1.1 |
| 1.6 | ✅ Add scan progress streaming (SSE event bus + stream endpoint + `useScanStream` hook + `LiveScanProgress` panel) | Done | 1.1 |
| 1.7 | End-to-end test: trigger scan during market hours, verify candidates appear with live progress | 30 min | 1.5, 1.6 |

### Phase 2: Regime Context (Make it smart) — Priority 🟡

**Goal:** Discovery page shows current market regime alongside scan results.

| # | Task | Effort | Depends On |
|---|------|--------|------------|
| 2.1 | Create `GET /api/market/regime` endpoint — calls `detect_macro_regime` + `analyze_breadth` via Hermes, caches result in Redis (TTL 15 min) | 2 hr | — |
| 2.2 | Build regime sidebar component (badge, index changes, VIX, breadth) | 1.5 hr | 2.1 |
| 2.3 | Gate candidate actions by regime: RISK_OFF → disable "Draft Plan", show warning | 30 min | 2.2 |
| 2.4 | Include regime in scan prompt so agent scores relative to current conditions | 30 min | 2.1 |

### Phase 3: Candidate Deep-Dive (Make it useful) — Priority 🟡

**Goal:** Clicking a candidate shows chart, SEPA checklist, catalyst info, and R:R geometry.

| # | Task | Effort | Depends On |
|---|------|--------|------------|
| 3.1 | Candidate detail slide-out panel with chart (use broker `getHistoricalBars` for candlestick data) | 3 hr | — |
| 3.2 | SEPA 8-point checklist component (pass/fail indicators from scan data) | 1.5 hr | 3.1 |
| 3.3 | Entry/stop/target visualization on chart | 2 hr | 3.1 |
| 3.4 | Catalyst sidebar (earnings date, recent news via broker `getNews`) | 1.5 hr | 3.1 |
| 3.5 | "Evaluate Setup" button → triggers `evaluate-setup` skill, shows GO/WAIT/NO_GO verdict | 2 hr | 3.1 |

### Phase 4: Automation & History (Make it reliable) — Priority 🟢

**Goal:** Scans run automatically, results are preserved, system is self-healing.

| # | Task | Effort | Depends On |
|---|------|--------|------------|
| 4.1 | Verify and register Hermes cron: `pre-market-scan` at 8:15 AM ET | 1 hr | Phase 1 |
| 4.2 | Scan history view — list of past scans with date, status, candidate count | 1.5 hr | — |
| 4.3 | Compare scans — "NVDA was in scan 3 days ago at score 72, now 85" | 2 hr | 4.2 |
| 4.4 | Auto-promote top candidates to watchlist suggestions | 1 hr | Phase 1 |
| 4.5 | Scan quality metrics — track which candidates became proposals, which became profitable trades | 2 hr | Phase 1 |

---

## 7. Acceptance Criteria

### Must Pass (Phase 1 — MVP)

- [ ] User clicks "Run Scan" during market hours → within 5 minutes, sees 5-15 scored candidates
- [ ] Each candidate shows: symbol, company name, score (0-100), setup type, price, entry zone, stop, target, R:R, volume signal, sector
- [ ] Candidates are ranked by score descending
- [ ] Stocks appearing in multiple broker data sources (movers + most active) get a bonus
- [ ] If agent fails or times out, scan shows FAILED (not stuck on RUNNING)
- [ ] If market is closed, user sees clear message with next-open time but can still view last results
- [ ] "Deep Analyze" button triggers analysis and navigates to Analysis page
- [ ] NO_TRADE is returned when no candidates score ≥ 50

### Should Pass (Phase 2-3)

- [ ] Regime sidebar shows current market regime with visual badge
- [ ] Clicking a candidate shows detail panel with chart and SEPA checklist
- [ ] Candidate actions are gated by regime (RISK_OFF disables trade actions)
- [ ] Entry/stop/target levels are visualized on the chart

### Nice to Have (Phase 4)

- [ ] Scan runs automatically at 8:15 AM ET on market days
- [ ] Scan history is accessible with filtering
- [ ] System tracks which scan candidates became successful trades

---

## 8. Risk & Constraints

| Risk | Mitigation |
|------|-----------|
| MCP tools may be slow or rate-limited | Cache TradingView analysis results; batch requests; timeout per-stock at 30s |
| Agent may hallucinate scores | Scoring criteria are explicit in prompt; POST validation rejects invalid payloads |
| Broker API may return sparse data (pre-market, holidays) | Fallback universe of 24 liquid stocks ensures scan always has candidates to analyze |
| Agent may not POST results back | 10-minute auto-expiry on RUNNING scans; fire-and-forget error handler marks FAILED |
| Weekend scans produce stale results | Soft warning "Data from Friday close" — don't block, but be transparent |

---

## 9. Non-Goals (V1)

- Real-time streaming quotes on the Discovery page (use broker dashboard for that)
- Options flow / dark pool data
- Custom screener builder (user-defined filters)
- Social sentiment integration
- Backtesting scan criteria against historical data
