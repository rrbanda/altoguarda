# UI/UX Implementation Plan

**Status:** DRAFT  
**Date:** 2026-10-31  
**Source skills:** 14 UI skills (12 dashboard + ui-shell + agent-chat-interface)  
**Approach:** Mock-first — every page renders with realistic fixtures;
API integration is a separate task per page.

---

## Dependency Graph

```
Phase 0: Bootstrap
    │
    ▼
Phase 1: Shell & Infrastructure ─────────────────────────────────┐
    │                                                             │
    ▼                                                             │
Phase 2: Overview (first real page)                               │
    │                                                             │
    ├──────────────┬──────────────┬──────────────┐                │
    ▼              ▼              ▼              ▼                │
Phase 3:      Phase 4:      Phase 5:      Phase 6:               │
Discovery     Approval      Positions     Agent Chat              │
    │              │         & Orders          │                  │
    │              │              │             │                  │
    ├──────────────┴──────────────┤             │                  │
    ▼                             ▼             ▼                  │
Phase 7:                    Phase 8:      Phase 9:                │
Performance                 Risk          Health, Alerts,         │
                                          Journal, Briefings,    │
                                          Replay, Settings       │
                                                                  │
Phase 10: API Integration (connects mock pages to real backends) ◄┘
Phase 11: Polish & Accessibility
```

---

## Phase 0 — Project Bootstrap

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 0.1 | Initialize Next.js 14+ App Router project with TypeScript | 1h | `package.json`, `tsconfig.json`, `next.config.ts` |
| 0.2 | Install and configure Tailwind CSS 3 + PostCSS | 30m | `tailwind.config.ts`, `globals.css` |
| 0.3 | Install Radix UI primitives (`@radix-ui/react-*`) | 30m | Package deps |
| 0.4 | Install Lucide React icons | 15m | Package dep |
| 0.5 | Install @assistant-ui/react + @ai-sdk/react | 30m | Package deps |
| 0.6 | Install Recharts and/or Lightweight Charts (TradingView) | 30m | Package deps |
| 0.7 | Set up ESLint + Prettier with trading-app-specific rules | 30m | `.eslintrc.json`, `.prettierrc` |
| 0.8 | Create mock data layer (`src/mocks/`) with typed fixtures | 2h | Mock positions, orders, quotes, account, regime, alerts, etc. |
| 0.9 | Create shared TypeScript types (`src/types/`) | 2h | Types matching domain-model.md + implementation-architecture.md schema |
| 0.10 | Set up CSS custom properties (theme tokens from ui-shell) | 1h | `globals.css` with light/dark variables |

**Phase 0 total: ~9 hours**

---

## Phase 1 — Shell & Infrastructure

**Source:** `ui-shell/SKILL.md`  
**Prerequisite:** Phase 0  
**This is the foundation every page renders inside.**

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 1.1 | Dashboard layout component — sidebar + header + content area | 3h | `app/(dashboard)/layout.tsx` |
| 1.2 | Header bar — logo, mode badge (PAPER/LIVE), health dot, alert badge, user menu | 2h | `components/shell/Header.tsx` |
| 1.3 | Mode badge — PAPER (blue) / LIVE (amber), server-driven, no toggle | 1h | `components/shell/ModeBadge.tsx` |
| 1.4 | Sidebar navigation — all 15 route items, active state, collapse, badges | 3h | `components/shell/Sidebar.tsx` |
| 1.5 | Mobile bottom tab bar (< 640px breakpoint) | 2h | `components/shell/MobileNav.tsx` |
| 1.6 | Route stubs — empty pages for all 15 routes | 1h | All `page.tsx` files from ui-shell route map |
| 1.7 | Dark mode — system preference detection, manual toggle, localStorage, no flash | 2h | `components/shell/ThemeProvider.tsx` |
| 1.8 | WebSocket provider (mock) — context + state (connected/reconnecting/disconnected) | 3h | `providers/WebSocketProvider.tsx` |
| 1.9 | Toast notification system — top-right stack, auto-dismiss, color types | 2h | `components/ui/Toast.tsx` |
| 1.10 | Error boundary (page-level) — retry button, error display | 1h | `components/shell/ErrorBoundary.tsx` |
| 1.11 | Error boundary (component-level) — individual card failure isolation | 1h | `components/ui/CardErrorBoundary.tsx` |
| 1.12 | Skeleton loader components matching card/table/chart shapes | 2h | `components/ui/Skeleton.tsx` |
| 1.13 | Data freshness indicator — timestamp, color (green/yellow/red), tooltip | 1h | `components/ui/FreshnessIndicator.tsx` |
| 1.14 | Empty state components — contextual messages with CTAs | 1h | `components/ui/EmptyState.tsx` |
| 1.15 | Auth guard (mock) — redirect to login, session context | 2h | `providers/AuthProvider.tsx` |
| 1.16 | SWR configuration — deduplication, revalidation, error retry | 1h | `lib/swr-config.ts` |

**Phase 1 total: ~28 hours**

---

## Phase 2 — Overview Dashboard

**Source:** `dashboard-overview/SKILL.md`  
**Prerequisite:** Phase 1  
**This is the landing page — validates the shell works end-to-end.**

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 2.1 | Equity card — dollar value, % change, 30-day sparkline | 2h | `components/overview/EquityCard.tsx` |
| 2.2 | Today P&L card — realized + unrealized, loss limit progress bar | 2h | `components/overview/PnlCard.tsx` |
| 2.3 | Regime card — badge, heat gauge, data source timestamps | 2h | `components/overview/RegimeCard.tsx` |
| 2.4 | Positions summary panel — table with real-time P&L, R-multiple, stop status | 3h | `components/overview/PositionsPanel.tsx` |
| 2.5 | Pending actions panel — approval count, unprotected positions alert | 2h | `components/overview/PendingPanel.tsx` |
| 2.6 | Alert feed — chronological, grouped by severity, clickable | 2h | `components/overview/AlertFeed.tsx` |
| 2.7 | Circuit breaker gauges — 4 progress bars with color thresholds | 3h | `components/overview/CircuitBreakers.tsx` |
| 2.8 | Overview page assembly — compose all cards with responsive grid | 2h | `app/(dashboard)/page.tsx` |
| 2.9 | Responsive testing — desktop / tablet / mobile layouts | 2h | CSS adjustments |

**Phase 2 total: ~20 hours**

---

## Phase 3 — Discovery & Watchlist

**Source:** `dashboard-discovery/SKILL.md`  
**Prerequisite:** Phase 2  
**Most complex page — charting, candidate evaluation, watchlist.**

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 3.1 | Regime context sidebar — badge, index sparklines, VIX, breadth | 3h | `components/discovery/RegimeContext.tsx` |
| 3.2 | Scan results list — scored candidates, setup type badges, multi-scan indicator | 3h | `components/discovery/ScanResults.tsx` |
| 3.3 | Scan metadata bar — strategies run, universe size, duration, data quality | 1h | `components/discovery/ScanMeta.tsx` |
| 3.4 | TradingView Lightweight Charts integration — candlestick + volume | 4h | `components/charts/CandlestickChart.tsx` |
| 3.5 | Chart overlays — MA lines (21/50/150/200), RSI, RS line, volume avg | 3h | Chart overlay config |
| 3.6 | VCP contraction annotations — mark contraction zones on chart | 3h | `components/charts/VcpAnnotations.tsx` |
| 3.7 | Buy point / stop / target level markers on chart | 2h | Chart annotation layer |
| 3.8 | Timeframe selector — daily / weekly / intraday | 1h | `components/charts/TimeframeSelector.tsx` |
| 3.9 | SEPA 8-point checklist — pass/fail with actual values | 2h | `components/discovery/SepaChecklist.tsx` |
| 3.10 | Catalyst summary card — earnings, filings, news, institutional | 2h | `components/discovery/CatalystCard.tsx` |
| 3.11 | Risk/reward geometry card — entry zone, stop, targets (1R/2R/3R) | 2h | `components/discovery/RiskRewardCard.tsx` |
| 3.12 | Candidate detail panel — compose chart + checklist + catalyst + R:R | 2h | `components/discovery/CandidateDetail.tsx` |
| 3.13 | Watchlist table — status badges, distance %, alerts, actions | 3h | `components/discovery/WatchlistTable.tsx` |
| 3.14 | Watchlist edit modal — entry zone, alert thresholds, notes | 2h | `components/discovery/WatchlistEditModal.tsx` |
| 3.15 | Market breadth strip — bottom bar with progress bars | 2h | `components/discovery/BreadthStrip.tsx` |
| 3.16 | Discovery page assembly — 3-panel layout, responsive collapse | 3h | `app/(dashboard)/discover/page.tsx` |

**Phase 3 total: ~37 hours**

---

## Phase 4 — Trade Approval

**Source:** `dashboard-approval/SKILL.md`  
**Prerequisite:** Phase 2  
**Safety-critical page — must render order parameters exactly.**

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 4.1 | Approval queue list — pending proposals with countdown timers | 3h | `components/approval/ApprovalQueue.tsx` |
| 4.2 | Recent decisions list — approved/rejected/expired with timestamps | 2h | `components/approval/RecentDecisions.tsx` |
| 4.3 | Order parameters card — exact fields the broker will receive | 3h | `components/approval/OrderParamsCard.tsx` |
| 4.4 | Bracket order display — parent + stop + target as tree | 2h | `components/approval/BracketDisplay.tsx` |
| 4.5 | Risk assessment card — risk amount, R:R, heat impact, sector check | 3h | `components/approval/RiskAssessment.tsx` |
| 4.6 | Trade rationale card — setup type, SEPA score, regime, RS, catalyst | 2h | `components/approval/TradeRationale.tsx` |
| 4.7 | Approval hash card — SHA-256 display, field list, explanation text | 2h | `components/approval/ApprovalHash.tsx` |
| 4.8 | Live price drift check — real-time price vs proposal, drift % bar | 2h | `components/approval/DriftCheck.tsx` |
| 4.9 | Approve button + confirmation dialog — PAPER: simple, LIVE: Ed25519 flow | 3h | `components/approval/ApproveAction.tsx` |
| 4.10 | Reject button + reason picker — predefined options + free text | 2h | `components/approval/RejectAction.tsx` |
| 4.11 | Expiry countdown timer — visual, amber at 5 min, auto-reject on expiry | 1h | `components/approval/ExpiryTimer.tsx` |
| 4.12 | Exit approval variant — P&L context, tax implications, alternative options | 2h | `components/approval/ExitApproval.tsx` |
| 4.13 | Approval detail page assembly — compose all cards | 2h | `app/(dashboard)/approvals/page.tsx` |

**Phase 4 total: ~29 hours**

---

## Phase 5 — Positions & Orders

**Source:** `dashboard-positions/SKILL.md`, `dashboard-orders/SKILL.md`  
**Prerequisite:** Phase 2

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 5.1 | Positions table — expandable rows, real-time P&L, stop status icons | 3h | `components/positions/PositionsTable.tsx` |
| 5.2 | Position detail card — trade plan, protective orders, audit trail | 4h | `components/positions/PositionDetail.tsx` |
| 5.3 | Position inline chart — entry/stop/target markers, MA overlays | 3h | `components/positions/PositionChart.tsx` |
| 5.4 | Trail stop / exit action buttons in position detail | 2h | `components/positions/PositionActions.tsx` |
| 5.5 | Orders table — all orders with state, fill info, broker IDs | 3h | `components/orders/OrdersTable.tsx` |
| 5.6 | Order state machine visualization — horizontal pipeline | 3h | `components/orders/StateMachine.tsx` |
| 5.7 | Bracket order tree — parent + children as indented tree | 2h | `components/orders/BracketTree.tsx` |
| 5.8 | Fill details expandable — price, qty, timestamp per fill | 2h | `components/orders/FillDetails.tsx` |
| 5.9 | Trade history table — closed positions with R-multiple, filters | 3h | `components/positions/TradeHistory.tsx` |
| 5.10 | Equity curve chart — line + drawdown shading + benchmark overlay | 4h | `components/charts/EquityCurve.tsx` |
| 5.11 | R-multiple distribution histogram | 2h | `components/charts/RDistribution.tsx` |
| 5.12 | Trade scatter plot — holding period vs R, colored by setup type | 2h | `components/charts/TradeScatter.tsx` |
| 5.13 | Positions page assembly | 2h | `app/(dashboard)/positions/page.tsx` |
| 5.14 | Orders page assembly | 2h | `app/(dashboard)/orders/page.tsx` |

**Phase 5 total: ~37 hours**

---

## Phase 6 — Agent Chat

**Source:** `agent-chat-interface/SKILL.md`  
**Prerequisite:** Phase 1  
**Parallel with phases 3-5 — independent of dashboard pages.**

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 6.1 | Hermes-compatible ExternalStoreRuntime adapter | 6h | `lib/hermes-runtime.ts` |
| 6.2 | AssistantRuntimeProvider wrapper with session management | 3h | `providers/AssistantProvider.tsx` |
| 6.3 | Chat thread layout — sessions sidebar + thread + composer | 3h | `app/(chat)/layout.tsx`, `app/(chat)/page.tsx` |
| 6.4 | UserMessage component — avatar, markdown, timestamp, edit | 2h | `components/chat/UserMessage.tsx` |
| 6.5 | AssistantMessage component — avatar, streaming text, cursor | 3h | `components/chat/AssistantMessage.tsx` |
| 6.6 | Reasoning/thinking block — collapsible, monospace, streamed | 2h | `components/chat/ReasoningBlock.tsx` |
| 6.7 | Generic tool call card — running (spinner) → success/error | 3h | `components/chat/GenericToolCard.tsx` |
| 6.8 | Rich tool cards — portfolio, scan_market, evaluate_setup, get_account | 6h | `components/chat/tools/*.tsx` (4-6 cards) |
| 6.9 | defineToolkit registry mapping MCP tools to card components | 2h | `lib/tool-toolkit.ts` |
| 6.10 | Composer — multi-line, send/cancel, suggested prompts, context-aware | 3h | `components/chat/Composer.tsx` |
| 6.11 | Session sidebar — grouped by date, click to load, pin, delete | 3h | `components/chat/SessionSidebar.tsx` |
| 6.12 | Inline action buttons — "Approve Trade →", "View in Discovery →" | 2h | `components/chat/ActionButtons.tsx` |
| 6.13 | Stall detection — 30s/60s timeout warnings with cancel | 1h | `components/chat/StallDetector.tsx` |
| 6.14 | Chat API route — POST relay, SSE streaming from Hermes WS | 4h | `app/api/chat/route.ts` |
| 6.15 | Chat page — full-screen mobile, panel on desktop | 2h | Chat layout responsive |

**Phase 6 total: ~45 hours**

---

## Phase 7 — Performance Analytics

**Source:** `dashboard-performance/SKILL.md`  
**Prerequisite:** Phase 5 (reuses chart components)

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 7.1 | Performance header — paper/live toggle, date range picker, CSV export | 2h | `components/performance/PerformanceHeader.tsx` |
| 7.2 | Summary stats cards — total R, win rate, profit factor, expectancy, Sharpe | 3h | `components/performance/SummaryStats.tsx` |
| 7.3 | Full equity curve (extended from 5.10) — monthly annotations, period selector | 2h | Extension of `EquityCurve.tsx` |
| 7.4 | Trade analysis table — per-trade breakdown, sortable, filterable | 3h | `components/performance/TradeAnalysis.tsx` |
| 7.5 | Breakdown by setup type — table + small bar charts | 2h | `components/performance/SetupBreakdown.tsx` |
| 7.6 | Breakdown by regime — returns per regime, bar chart | 2h | `components/performance/RegimeBreakdown.tsx` |
| 7.7 | MFE/MAE chart — max favorable / adverse excursion scatter | 3h | `components/charts/MfeMAeChart.tsx` |
| 7.8 | Benchmark comparison — SPY overlay, alpha calculation | 2h | `components/performance/BenchmarkComparison.tsx` |
| 7.9 | Risk-adjusted metrics — Sharpe, Sortino, Calmar, max DD duration | 2h | `components/performance/RiskMetrics.tsx` |
| 7.10 | Performance page assembly | 2h | `app/(dashboard)/performance/page.tsx` |

**Phase 7 total: ~23 hours**

---

## Phase 8 — Risk Monitor

**Source:** `dashboard-risk/SKILL.md`  
**Prerequisite:** Phase 2 (reuses circuit breaker gauges)

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 8.1 | Circuit breaker section (extended from 2.7) — full risk thresholds | 2h | Extension of `CircuitBreakers.tsx` |
| 8.2 | Position heat map — treemap or stacked bar by position | 3h | `components/risk/HeatMap.tsx` |
| 8.3 | Sector exposure pie chart — GICS sectors with concentration limits | 2h | `components/risk/SectorExposure.tsx` |
| 8.4 | Correlation matrix — heatmap grid for held positions | 3h | `components/risk/CorrelationMatrix.tsx` |
| 8.5 | Buying power meter — available vs used vs reserved | 2h | `components/risk/BuyingPower.tsx` |
| 8.6 | Risk policy display — read-only CONFIG.md values table | 2h | `components/risk/PolicyDisplay.tsx` |
| 8.7 | Risk history chart — heat/drawdown over time | 2h | `components/risk/RiskHistory.tsx` |
| 8.8 | Risk page assembly | 2h | `app/(dashboard)/risk/page.tsx` |

**Phase 8 total: ~18 hours**

---

## Phase 9 — Supporting Pages

**Prerequisites:** Phases 2-8 (reuse components from earlier phases)

### 9A — Trade Journal

**Source:** `dashboard-journal/SKILL.md`

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9A.1 | Journal entry card — setup snapshot, rule adherence, lessons, tags | 3h | `components/journal/JournalEntry.tsx` |
| 9A.2 | Journal list with filters — date, setup type, R-range, tags, search | 3h | `components/journal/JournalList.tsx` |
| 9A.3 | New/edit journal entry form — structured fields + free text | 3h | `components/journal/JournalForm.tsx` |
| 9A.4 | Pattern recognition summary — recurring mistakes, best setups | 2h | `components/journal/PatternSummary.tsx` |
| 9A.5 | Journal page assembly | 1h | `app/(dashboard)/journal/page.tsx` |

**9A total: ~12 hours**

### 9B — System Health

**Source:** `dashboard-health/SKILL.md`

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9B.1 | Service status cards — broker, MCP servers, database, WebSocket | 3h | `components/health/ServiceStatus.tsx` |
| 9B.2 | Data freshness dashboard — per-source timestamp and freshness color | 2h | `components/health/DataFreshness.tsx` |
| 9B.3 | Cron job status table — last run, next run, success/fail | 2h | `components/health/CronStatus.tsx` |
| 9B.4 | Reconciliation results — last run, match/mismatch, details | 2h | `components/health/ReconResults.tsx` |
| 9B.5 | Event log — recent system events, filterable | 2h | `components/health/EventLog.tsx` |
| 9B.6 | Health page assembly | 1h | `app/(dashboard)/health/page.tsx` |

**9B total: ~12 hours**

### 9C — Alert Center

**Source:** `dashboard-alerts/SKILL.md`

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9C.1 | Alert list — grouped by severity, inline actions, acknowledge | 3h | `components/alerts/AlertList.tsx` |
| 9C.2 | Alert detail — full context, linked entities, action buttons | 2h | `components/alerts/AlertDetail.tsx` |
| 9C.3 | Alert filters — category, severity, date range, acknowledged | 1h | `components/alerts/AlertFilters.tsx` |
| 9C.4 | Notification preferences panel — channel/category matrix | 2h | `components/alerts/NotificationPrefs.tsx` |
| 9C.5 | Alert page assembly | 1h | `app/(dashboard)/alerts/page.tsx` |

**9C total: ~9 hours**

### 9D — Briefings & Reviews

**Source:** `dashboard-briefing/SKILL.md`

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9D.1 | Morning briefing renderer — 8 sections, structured layout | 4h | `components/briefing/MorningBriefing.tsx` |
| 9D.2 | EOD review renderer — reconciliation, stops, carry risk, notes | 3h | `components/briefing/EodReview.tsx` |
| 9D.3 | Weekly review renderer — net R, regime outlook, improvements | 2h | `components/briefing/WeeklyReview.tsx` |
| 9D.4 | Briefing history navigation — calendar picker, prev/next | 2h | `components/briefing/BriefingNav.tsx` |
| 9D.5 | Briefing page assembly | 1h | `app/(dashboard)/briefings/page.tsx` |

**9D total: ~12 hours**

### 9E — Replay & Demo

**Source:** `dashboard-replay/SKILL.md`

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9E.1 | Timeline controls — date picker, play/pause, speed selector | 3h | `components/replay/TimelineControls.tsx` |
| 9E.2 | Replay mode banner — persistent "REPLAY" label on all elements | 1h | `components/replay/ReplayBanner.tsx` |
| 9E.3 | Simulated pipeline view — decision log at each step | 3h | `components/replay/PipelineView.tsx` |
| 9E.4 | Demo scenario picker — predefined scenarios with descriptions | 2h | `components/replay/ScenarioPicker.tsx` |
| 9E.5 | Replay page assembly | 1h | `app/(dashboard)/replay/page.tsx` |

**9E total: ~10 hours**

### 9F — Settings (read-only config view)

| # | Task | Est. | Deliverable |
|---|------|------|-------------|
| 9F.1 | Config display — grouped sections from CONFIG.md, read-only | 3h | `components/settings/ConfigDisplay.tsx` |
| 9F.2 | Account info — broker connection status, mode, account alias | 2h | `components/settings/AccountInfo.tsx` |
| 9F.3 | Settings page assembly | 1h | `app/(dashboard)/settings/page.tsx` |

**9F total: ~6 hours**

**Phase 9 total: ~61 hours**

---

## Phase 10 — API Integration

**Replace mock data with real API calls. One task per data domain.**

| # | Task | Est. | Notes |
|---|------|------|-------|
| 10.1 | Portfolio API routes — equity, positions, P&L from broker adapter | 4h | `app/api/portfolio/route.ts` |
| 10.2 | Orders API routes — order CRUD, state queries from broker adapter | 4h | `app/api/orders/route.ts` |
| 10.3 | Scan/discovery API — proxy to momentum-mcp scan tools | 3h | `app/api/scan/route.ts` |
| 10.4 | Regime API — proxy to momentum-mcp breadth tools | 2h | `app/api/regime/route.ts` |
| 10.5 | Approval API — proposals CRUD, hash verification, approve/reject | 4h | `app/api/approvals/route.ts` |
| 10.6 | Alerts API — alert CRUD, acknowledge, preferences | 3h | `app/api/alerts/route.ts` |
| 10.7 | Journal API — journal entry CRUD, search | 3h | `app/api/journal/route.ts` |
| 10.8 | Health API — service status, data freshness, cron status | 3h | `app/api/health/route.ts` |
| 10.9 | Briefing API — retrieve generated briefings from Hermes memory | 2h | `app/api/briefings/route.ts` |
| 10.10 | WebSocket upgrade — connect to real Hermes instance | 4h | `providers/WebSocketProvider.tsx` upgrade |
| 10.11 | Auth integration — real session management, login page | 4h | `app/(auth)/login/page.tsx` + middleware |
| 10.12 | Chart data API — proxy to broker/momentum-mcp for OHLCV bars | 3h | `app/api/charts/route.ts` |

**Phase 10 total: ~39 hours**

---

## Phase 11 — Polish & Accessibility

| # | Task | Est. | Notes |
|---|------|------|-------|
| 11.1 | WCAG 2.1 AA audit — keyboard nav, ARIA labels, focus management | 4h | All components |
| 11.2 | Screen reader testing — financial data, real-time updates, alerts | 3h | ARIA live regions |
| 11.3 | High contrast mode — ensure all text readable | 2h | CSS adjustments |
| 11.4 | Reduced motion — disable animations when preferred | 1h | `prefers-reduced-motion` |
| 11.5 | Color independence — icons + shapes for profit/loss, not just red/green | 2h | All financial displays |
| 11.6 | Loading/error state review — every page has skeleton, error boundary, empty state | 3h | Audit all pages |
| 11.7 | Mobile testing — all pages usable on phone-sized viewport | 4h | Responsive fixes |
| 11.8 | Performance optimization — bundle analysis, lazy loading, code splitting | 3h | Next.js optimization |
| 11.9 | Lighthouse audit — LCP < 2.5s, FID < 100ms, CLS < 0.1 | 2h | Performance tuning |

**Phase 11 total: ~24 hours**

---

## Summary

| Phase | Description | Hours | Components |
|-------|-------------|-------|------------|
| 0 | Bootstrap | 9 | Project setup, types, mocks |
| 1 | Shell & Infrastructure | 28 | 16 shared components |
| 2 | Overview | 20 | 7 page components |
| 3 | Discovery & Watchlist | 37 | 16 components + charting |
| 4 | Approval | 29 | 13 components |
| 5 | Positions & Orders | 37 | 14 components |
| 6 | Agent Chat | 45 | 15 components + runtime |
| 7 | Performance | 23 | 10 components |
| 8 | Risk Monitor | 18 | 8 components |
| 9 | Supporting Pages | 61 | 6 pages, ~30 components |
| 10 | API Integration | 39 | 12 API routes |
| 11 | Polish & Accessibility | 24 | Cross-cutting |
| **Total** | | **~370 hours** | **~160 components** |

---

## Suggested Sprint Plan (2-week sprints)

| Sprint | Phases | Focus | Demo-able after? |
|--------|--------|-------|------------------|
| 1 | 0 + 1 | Project bootstrap + shell infrastructure | ✅ Empty app with nav |
| 2 | 2 + 8 | Overview + Risk monitor | ✅ Dashboard with mock data |
| 3 | 3 | Discovery & charting | ✅ Candidate screening |
| 4 | 4 + 5 | Approval + positions | ✅ Trade approval flow |
| 5 | 6 | Agent chat | ✅ Agent conversation |
| 6 | 7 + 9A-9C | Performance + journal + alerts | ✅ Full analytics |
| 7 | 9D-9F + 10 | Briefings + replay + API integration | ✅ Connected to backend |
| 8 | 11 | Polish & accessibility | ✅ Production-ready |

---

## Reusable Component Library (shared across pages)

These components are built once and used across multiple pages:

| Component | Used by pages | Build in phase |
|-----------|--------------|----------------|
| `CandlestickChart` | Discovery, Positions, Replay | 3 |
| `EquityCurve` | Positions, Performance | 5 |
| `CircuitBreakers` | Overview, Risk | 2 |
| `FreshnessIndicator` | All pages | 1 |
| `ModeBadge` | Shell (all pages) | 1 |
| `Skeleton` | All pages | 1 |
| `Toast` | All pages | 1 |
| `EmptyState` | All pages | 1 |
| `ErrorBoundary` | All pages | 1 |
| `RDistribution` | Positions, Performance | 5 |
| `TradeScatter` | Positions, Performance | 5 |

---

## Mock Data Fixtures Required (Phase 0.8)

| Fixture | Shape | Notes |
|---------|-------|-------|
| `mock-account.ts` | Account equity, buying power, cash, mode | Matches implementation-architecture.md |
| `mock-positions.ts` | 3-5 open positions with stops, entries, R-multiples | Realistic AAPL/MSFT/NVDA |
| `mock-orders.ts` | Active + historical orders, bracket trees | All state machine states |
| `mock-proposals.ts` | 2 pending, 3 recent (approved/rejected/expired) | With full trade plans |
| `mock-quotes.ts` | Real-time quote simulation (interval updates) | SPY + held positions |
| `mock-regime.ts` | Current regime + breadth data | RISK_ON/MODERATE/CAUTIOUS states |
| `mock-alerts.ts` | 5-10 alerts across all categories | CRITICAL, WARNING, INFO |
| `mock-journal.ts` | 5 journal entries with tags and R-multiples | Mix of wins and losses |
| `mock-scan-results.ts` | 12 candidates with scores and setup types | Full evaluation data |
| `mock-health.ts` | Service status, data freshness, cron results | Healthy + degraded examples |
| `mock-briefing.ts` | Morning + EOD + weekly briefing content | Structured output |
| `mock-chart-data.ts` | 90 days OHLCV for 5 stocks | With VCP pattern |

---

## Key Risks

| Risk | Mitigation |
|------|------------|
| TradingView Lightweight Charts doesn't support all annotations | Evaluate in Phase 3.4, fall back to Recharts if needed |
| @assistant-ui/react API changes | Pin version, read docs in Phase 6.1 |
| Hermes WebSocket protocol differs from spec | Mock first, validate against real Hermes in Phase 10.10 |
| 160 components is a lot of surface area | Storybook for visual regression (add if sprint velocity drops) |
| Mobile layout for financial tables | Accept scrollable tables on mobile, optimize cards only |
