# Swing Trading Domain Plan — Making Paper Mode Usable

**Date:** 2026-11-01  
**Persona:** Individual generating income through swing trading (2–20 day holds)  
**Goal:** Every page a user opens should show useful, real data — or clearly explain why it's empty and what to do next.

---

## Current State Assessment

### What's actually working right now

| Layer | Status | Evidence |
|-------|--------|----------|
| **Alpaca paper account** | ✅ Connected | $100K equity, API returns real data |
| **PostgreSQL** | ✅ Running | 16 tables, schema pushed |
| **Redis** | ✅ Running | Health check returns PONG |
| **Auth** | ✅ GitHub OAuth | Login with GitHub, session works |
| **Hermes agent** | ✅ Running | Pod healthy, gateway responding |
| **momentum-mcp** | ✅ 101 tools registered | `detect_macro_regime` → "Transitioning", `analyze_breadth` → 90/100 |
| **34 agent skills** | ✅ Mounted as ConfigMaps | Morning briefing, scan-market, evaluate-setup, etc. |
| **5 cron job configs** | ⚠️ Config exists but NOT registered | `hermes cron list` → "No scheduled jobs" |
| **Briefings page** | ✅ Working | 2 test briefings render with sections, status badges, action items |
| **Web deployment** | ✅ On OpenShift | Route accessible, GH Actions CI builds |

### What the user sees page by page

| Page | What shows | Why | Severity |
|------|-----------|-----|----------|
| **Overview** | Equity $100K ✅, P&L ✅, Regime card | Real Alpaca data flowing | ✅ Useful |
| **Discover** | Empty "No scan results" | Agent hasn't run `scan-market` yet | 🟡 Expected |
| **Watchlist** | Empty | No stocks added | 🟡 Expected |
| **Proposals** | Empty | No trade proposals created | 🟡 Expected |
| **Approvals** | Empty | No approved proposals | 🟡 Expected |
| **Orders** | Empty | No orders placed | 🟡 Expected |
| **Positions** | Empty | No positions open | 🟡 Expected |
| **Performance** | Empty/zeroes | No closed trades | 🟡 Expected |
| **Journal** | Empty | No journal entries | 🟡 Expected |
| **Risk** | Shows default limits | Risk engine computing but no positions to evaluate | 🟡 OK |
| **Health** | Services status | Shows DB, Redis, Broker status | ✅ Useful |
| **Replay** | Empty placeholder | Feature not built | 🔴 Remove or hide |
| **Alerts** | Empty | No events generated | 🟡 Expected |
| **Briefings** | 2 test briefings | Working end-to-end | ✅ Useful |
| **Settings** | Config display | Shows mode, broker info | ✅ Useful |
| **Agent Chat** | Chat interface | Connects to Hermes | ⚠️ Needs testing |

### The core problem

The product is a **shell with plumbing** — all the infrastructure works, but a swing trader opening it for the first time has no idea what to do. There's no guided workflow, no data flowing through the pipeline, and no evidence the system can actually find and execute trades.

---

## What a Swing Trader Actually Needs (Daily Workflow)

### Morning (pre-market, 7:30-9:30 AM ET)
1. **Morning briefing** — What happened overnight? What's the regime? Any earnings today?
2. **Regime check** — Am I in RISK_ON/CAUTIOUS/OFF? How many positions can I hold?
3. **Scan results** — What stocks look interesting? Agent-curated candidates.
4. **Watchlist review** — Are any watchlist stocks approaching entry zones?

### Market hours (9:30 AM - 4:00 PM ET)
5. **Monitor positions** — Real-time P&L, stop status, news on held stocks
6. **Evaluate setups** — Deep-dive a candidate: technicals, volume, catalysts
7. **Enter trades** — Draft plan → risk gate → approve → bracket order
8. **Manage exits** — Trail stops, time stops, thesis-broken exits

### After close (4:00 PM - 5:00 PM ET)
9. **EOD review** — What happened today? P&L, stop status, after-hours news
10. **Journal** — Notes on trades taken/missed, lessons learned

### Weekly (Saturday)
11. **Weekly review** — Week's performance, regime trend, strategy adherence

---

## Value Available from Existing Assets

### momentum-mcp (101 tools) — what the agent can already do

| Category | Key Tools | Trading Value |
|----------|-----------|---------------|
| **Screening** | `scan_screen`, `run_stock_screen`, `screen_stocks` | Find candidates matching SEPA/VCP criteria |
| **Technicals** | `analyze_technicals`, `get_tv_analysis`, `get_rsi`, `get_macd` | Multi-indicator setup evaluation |
| **Breadth** | `analyze_breadth`, `get_market_breadth` | Market health scoring (regime input) |
| **Regime** | `detect_macro_regime`, `analyze_sector_rotation` | Bull/bear/choppy classification |
| **Volume** | `analyze_volume_profile`, `detect_volume_anomaly` | Institutional activity detection |
| **Correlation** | `compute_correlation`, `analyze_beta` | Portfolio risk decomposition |
| **Historical data** | `get_historical_data`, `get_stock_data` | Chart analysis, backtesting inputs |
| **Fundamentals** | `get_financials`, `get_earnings_calendar` | Catalyst/earnings awareness |
| **Sectors** | `analyze_sector_rotation`, `get_sector_performance` | Rotation into/out of sectors |
| **Backtest** | `backtest_strategy`, `walk_forward_test` | Strategy validation |
| **News** | `get_market_news`, `analyze_sentiment` | Catalyst and risk awareness |

### Alpaca Paper API — what the broker adapter can already do

| Capability | Implementation | Status |
|-----------|---------------|--------|
| Account balance/equity | `getBalances()` | ✅ Working ($100K paper) |
| Submit market/limit/stop orders | `submitOrder()` | ✅ Built, untested live |
| Submit bracket orders (entry+stop+target) | `submitBracket()` | ✅ Built, untested |
| Cancel orders | `cancelOrder()`, `cancelAllOrders()` | ✅ Built |
| Get positions | `getPositions()` | ✅ Working |
| Get real-time quotes | `getQuote()`, `getQuotes()` | ✅ Built |
| Get order status | `getOrder()`, `getOpenOrders()` | ✅ Built |
| Get fills/executions | `getFills()` | ✅ Built |
| Market clock/calendar | Via API | ✅ Available |

### What's missing to make it useful

| Gap | Impact | What to do |
|-----|--------|-----------|
| **Cron jobs not registered** | No morning briefings, no EOD reviews | Register with `hermes cron create` |
| **Agent not connected to web API** | Agent can't write proposals, positions, or briefings to the dashboard | Set `ALTOGUARDA_API_URL` + `AGENT_API_KEY` on agent pod |
| **No Discover data** | Discover page empty | Agent needs to run `scan-market` → POST results to `/api/discover/scan` |
| **No trade lifecycle tested** | Can't verify order → fill → position → stop works | Run one end-to-end paper trade |
| **Regime not displayed from MCP** | Regime card shows default/stale | Agent should call `detect_macro_regime` → POST to regime endpoint |
| **Empty state UX is unhelpful** | User doesn't know what to do | Add guided onboarding / first-run prompts |

---

## Execution Plan — Phases

### Phase 1: Connect the Agent to the Web App (CRITICAL PATH)

Without this, the agent is a chatbot that can't write to the dashboard.

| # | Task | Detail |
|---|------|--------|
| 1.1 | Generate an API key | Create `AGENT_API_KEY` secret, add to web app's OpenShift secret |
| 1.2 | Set agent env vars | On the Hermes pod: `ALTOGUARDA_API_URL=https://altoguarda-web-...` and `ALTOGUARDA_API_KEY` |
| 1.3 | Test agent → web API | From agent pod, `curl` the health endpoint with the API key |
| 1.4 | Register cron jobs | Run `hermes cron create` for all 5 jobs (morning, eod, weekly, monthly, quarterly) |
| 1.5 | Verify first cron runs | Wait for morning briefing cron or trigger manually; confirm it writes to `/api/briefings` |

**Outcome:** Agent can write briefings, scan results, proposals to the web app.

### Phase 2: Make the Morning Workflow Work

This is what the user opens every morning. It needs to be valuable.

| # | Task | Detail |
|---|------|--------|
| 2.1 | **Morning briefing auto-generates** | Cron runs at 8 AM ET → agent calls MCP tools → writes structured briefing to DB |
| 2.2 | **Regime card shows real data** | Agent calls `detect_macro_regime` + `analyze_breadth` → POSTs to `/api/risk` or briefing metadata |
| 2.3 | **Discover page populates** | Agent runs `scan-market` skill → finds 5-15 candidates → POSTs to `/api/discover/scan` |
| 2.4 | **Watchlist gets candidates** | From Discover, user clicks "Add to Watchlist" → stock appears with live price tracking |
| 2.5 | **Watchlist price alerts work** | Background job evaluates watchlist prices → status changes (MONITORING → APPROACHING → IN_ZONE) → alert fires |

**Outcome:** User opens dashboard at 8:30 AM and sees: briefing, regime, scan candidates, watchlist status.

### Phase 3: Run One Complete Paper Trade

This proves the entire pipeline works end-to-end.

| # | Task | Detail |
|---|------|--------|
| 3.1 | **Pick a candidate from Discover** | Agent or user selects a stock from the scan results |
| 3.2 | **Evaluate setup** | Agent runs `evaluate-setup` → multi-timeframe analysis → GO/NO_GO verdict |
| 3.3 | **Create proposal** | Agent runs `draft-trade-plan` → writes proposal to `/api/proposals` with entry/stop/target/qty |
| 3.4 | **Risk gate evaluates** | Risk engine checks heat, drawdown, concentration → ALLOW or BLOCK |
| 3.5 | **User approves** | User clicks Approve on Proposals page → approval hash bound |
| 3.6 | **Bracket order submits** | System submits bracket (entry + stop + target) to Alpaca paper |
| 3.7 | **Order fills** | Market order fills → position created → stop and target orders active |
| 3.8 | **Position appears** | Positions page shows real-time P&L from Alpaca |
| 3.9 | **Verify protective stops** | Reconciliation confirms stop-loss order is ACTIVE at broker |
| 3.10 | **EOD review runs** | Agent generates EOD briefing with position status |

**Outcome:** One complete trade from discovery to position management. Proves the system works.

### Phase 4: Make Every Page Useful

Go through each page and ensure it has real data or a clear empty state with actionable guidance.

| Page | Action |
|------|--------|
| **Overview** | Wire regime from agent MCP data. Show latest briefing summary widget. Show pending proposals count. |
| **Discover** | Ensure scan results persist 7 days. Add "Run Scan Now" button (triggers agent). Show last scan timestamp. |
| **Watchlist** | Add from Discover. Show distance to buy point. Price alerts with push to Alerts page. |
| **Proposals** | Show active proposals with risk gate status. Approve/Reject buttons work. |
| **Orders** | Show bracket order tree (entry → stop → target). Real-time status from Alpaca. |
| **Positions** | Real-time P&L. Stop status badge. Days held. R-multiple. |
| **Performance** | Compute from closed positions. Show win rate, avg R, expectancy. Empty state: "Complete your first trade to see performance." |
| **Journal** | Link to positions. Pre-fill entry/exit data. Add lessons/tags. |
| **Risk** | Show real heat, drawdown, concentration from open positions. Regime-dependent limits. |
| **Health** | Already useful. Add cron job status (last run, next run). |
| **Briefings** | Already working. Ensure cron writes daily. |
| **Alerts** | Wire to order fills, risk warnings, watchlist triggers. |
| **Settings** | Show broker connection, strategy version, risk limits. |
| **Replay** | Either build with historical data or hide from nav until ready. |
| **Agent Chat** | Test Hermes chat works. Verify user can ask "scan for trades" and get results. |

### Phase 5: Polish the Swing Trader Experience

| # | Task | Detail |
|---|------|--------|
| 5.1 | **Guided onboarding** | First-login flow: "Welcome → Check your account → Run first scan → Add to watchlist → Your first trade" |
| 5.2 | **Overview dashboard summary** | Morning widget: "Today's briefing says CAUTIOUS. 3 positions open. 2 watchlist stocks approaching." |
| 5.3 | **Quick actions** | From Overview: "Run Scan", "View Briefing", "Review Proposals" |
| 5.4 | **Position management** | Trail stop button, close position, add to journal — all from Positions page |
| 5.5 | **Trade lifecycle timeline** | On each position: visual timeline showing discovery → proposal → approval → entry → management → exit |
| 5.6 | **Weekend mode** | Saturday: Weekly review briefing. Sunday: Next week prep. No trading prompts. |

---

## Priority and Effort

| Phase | Effort | Blocks | User Value |
|-------|--------|--------|------------|
| **1: Agent ↔ Web API** | 2-3 hours | Nothing | Unlocks everything |
| **2: Morning workflow** | 4-6 hours | Phase 1 | Daily usable value |
| **3: First paper trade** | 3-4 hours | Phase 1 | Proves the product works |
| **4: All pages useful** | 6-8 hours | Phases 2+3 | Complete product |
| **5: Polish** | 4-6 hours | Phase 4 | Professional feel |

**Critical path:** Phase 1 → Phase 2 + Phase 3 (parallel) → Phase 4 → Phase 5

**Total: ~20-27 hours of focused work to a usable swing trading product.**

---

## What NOT to Do

- ❌ Don't add LIVE mode — paper must be proven first (DEC-15 requires 50+ trades, 60+ days)
- ❌ Don't spend money on real trades yet — user said "do not waste any trade money for paper trade yet"
- ❌ Don't build the Replay feature yet — low value relative to the core workflow
- ❌ Don't add IBKR/Schwab adapters now — Alpaca paper is sufficient for validation
- ❌ Don't build charts — that's a separate, large feature
- ❌ Don't optimize UI before the data pipeline works — real data first, polish second

---

## Success Criteria

The product is "usable" when a swing trader can:

1. ✅ Open the app at 8 AM and read a morning briefing with regime, sectors, watchlist alerts
2. ✅ See 5-15 agent-curated candidates on the Discover page
3. ✅ Add candidates to Watchlist and get alerts when price approaches entry zone
4. ✅ View a complete trade proposal with entry/stop/target/risk analysis
5. ✅ Approve a proposal and see a bracket order execute on Alpaca paper
6. ✅ Monitor open positions with real-time P&L and verified stop protection
7. ✅ Read an EOD review summarizing the day
8. ✅ See weekly performance stats after closing trades
9. ✅ Trust the system because Health page shows everything green
10. ✅ Chat with the agent to ask questions about setups, positions, or strategy
