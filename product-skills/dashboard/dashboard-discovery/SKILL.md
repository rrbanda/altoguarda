---
name: dashboard-discovery
description: >
  Market discovery and watchlist management UI. Shows scan results with
  scored candidates, interactive setup evaluation cards, watchlist with
  entry zone proximity, and market regime context. The primary screen
  for finding and tracking trade opportunities before they become
  proposals. Integrates with scan-market, evaluate-setup, and
  watchlist-alerts skills.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Discovery, Screening, Watchlist, Trading, Swing-Trading]
    related_skills: [scan-market, evaluate-setup, analyze-catalysts, watchlist-alerts, assess-market-regime, draft-trade-plan]
---

# Dashboard — Discovery & Watchlist

**This page shows opportunities, NOT recommendations. Every candidate
includes data quality indicators and "no trade" is always a valid
outcome. Never imply a setup guarantees a profitable trade.**

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Discovery                 Last scan: 09:18 ET    │
├───────────────────────┬─────────────────────────────────────┤
│                       │                                     │
│  REGIME CONTEXT       │  SCAN RESULTS (12 candidates)       │
│  ┌─────────────────┐  │  ┌─────────────────────────────┐   │
│  │ 🟢 RISK_ON      │  │  │ AEHR  Score: 87  VCP+RS     │   │
│  │ SPY: ▲ +0.4%    │  │  │ ONON  Score: 82  Pullback   │   │
│  │ QQQ: ▲ +0.6%    │  │  │ CELH  Score: 78  VCP        │   │
│  │ VIX: 13.2       │  │  │ SMCI  Score: 75  Breakout   │   │
│  │ Breadth: 64%    │  │  │ ...8 more                   │   │
│  └─────────────────┘  │  └─────────────────────────────┘   │
│                       │                                     │
│  WATCHLIST (8 items)  │  CANDIDATE DETAIL                   │
│  ┌─────────────────┐  │  ┌─────────────────────────────┐   │
│  │ 🔵 AAPL  -1.2%  │  │  │ (selected candidate chart   │   │
│  │ 🟡 NVDA  +0.3%  │  │  │  and evaluation details)    │   │
│  │ 🟢 META  +0.8%  │  │  │                             │   │
│  │ ...5 more       │  │  │                             │   │
│  └─────────────────┘  │  └─────────────────────────────┘   │
│                       │                                     │
├───────────────────────┴─────────────────────────────────────┤
│  MARKET BREADTH STRIP                                       │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░  64% > 200 MA   7/11 ▲   │
└─────────────────────────────────────────────────────────────┘
```

## Section 1 — Regime Context Sidebar

Compact view of current market regime:
- Regime badge (RISK_ON / MODERATE / CAUTIOUS / OFF)
- Index performance (SPY, QQQ, IWM, RSP — intraday change)
- VIX current + 5-day trend sparkline
- Breadth: % stocks above 200 MA, 50 MA
- Sector participation count
- Last updated timestamp with freshness indicator

Click to expand → full `assess-market-regime` output with sector heatmap.

## Section 2 — Scan Results

### Candidate List

Sorted by composite score (descending). Each row:

| Element | Content |
|---------|---------|
| Rank | #1, #2, ... |
| Symbol | Ticker + company name |
| Score | 0-100 composite score (color-coded: green > 70, yellow > 60) |
| Setup type | VCP / Pullback / Breakout / PEAD / Multi-scan |
| Multi-scan badge | ⭐ if found in 2+ scans (with `MULTI_SCAN_BONUS`) |
| Price | Current price |
| Distance to buy point | % away from entry zone |
| R:R | Estimated reward-to-risk ratio |
| Volume signal | Accumulation ▲ / Distribution ▼ / Neutral ● |
| Sector | GICS sector |
| Earnings | Days until next earnings (⚠️ if within blackout) |

### Scan Metadata
- Which scan strategies ran (RS leaders, VCP screen, etc.)
- Universe size after filters
- Scan duration
- Data quality level (PASS/DEGRADED/STALE)

### Actions per candidate
- **Evaluate** → run `evaluate-setup` and show detail card
- **Add to watchlist** → add with entry zone and alert
- **Draft plan** → jump to `draft-trade-plan` workflow
- **Dismiss** → remove from this scan's results (with reason)

## Section 3 — Candidate Detail Card

When a candidate is selected, show:

### Technical Chart
- Daily candlestick chart (60-90 trading days)
- Moving averages: 21 EMA, 50 SMA, 150 SMA, 200 SMA
- Volume bars with 50-day average line
- VCP contraction annotations (if VCP setup)
- Buy point / pivot level marked
- Relative Strength line vs SPY

### Setup Evaluation Checklist
SEPA 8-point template with pass/fail indicators:

```
✅ Price > 150 SMA (rising)
✅ Price > 200 SMA (rising > 1 month)
✅ 150 SMA > 200 SMA
✅ 200 SMA trending up ≥ 1 month
✅ 52-week low ≥ 25% below current
✅ 52-week high within 25% of current
✅ RS rating ≥ 70 (current: 84)
✅ Price above 50 SMA (rising)
```

### Catalyst Summary
- Next earnings date and expected move
- Recent SEC filings (if any)
- News sentiment (last 7 days)
- Institutional activity (if available)

### Risk/Reward Geometry
- Entry zone: price range
- Stop level: with reasoning (swing low / base bottom)
- Target levels: 1R, 2R, 3R with price and % from entry
- Position size estimate at current risk parameters

## Section 4 — Watchlist

### Watchlist Table

| Column | Content |
|--------|---------|
| Status | 🔵 Monitoring / 🟡 Approaching / 🟢 In zone / 🔴 Broken |
| Symbol | Ticker |
| Current price | Real-time |
| Buy point | Target entry level |
| Distance | % from current to buy point |
| Alert | Active alert type and threshold |
| Added | Date added to watchlist |
| Expires | Auto-removal date (`WATCHLIST_EXPIRY_DEFAULT_DAYS`) |
| Notes | Brief annotation |

### Watchlist Actions
- Click row → show candidate detail card
- Edit entry zone / alert thresholds
- Remove from watchlist
- Convert to trade proposal (→ `draft-trade-plan`)

### Watchlist Alerts Overlay
When an alert triggers, show an overlay notification:
- Symbol, alert type, current price vs threshold
- "View" → navigate to candidate detail
- "Dismiss" → suppress this alert
- "Draft Plan" → jump directly to trade planning

## Section 5 — Market Breadth Strip

Persistent bottom bar showing:
- Percentage of stocks above 200 MA (progress bar)
- Percentage of stocks above 50 MA (progress bar)
- Sector participation (X of 11 sectors advancing)
- New highs vs new lows ratio
- All with real-time updates from `analyze_breadth` (momentum-mcp)

## Chart Interactions

### Drawing tools (minimal set)
- Horizontal line (for support/resistance levels)
- Trend line
- Price range measure (click two points → shows % and R)

### Chart overlays (toggleable)
- Moving averages (EMA 8/21, SMA 50/150/200)
- Volume
- RSI (14)
- Relative Strength vs SPY
- MACD

### Timeframe selector
- Daily (default for swing trading)
- Weekly (for trend context)
- Intraday 15m/60m (for entry timing only)

## Verification

- Scan results match the output of `scan-market` skill procedures
- Candidate scores use CONFIG.md weights (`SCORE_WEIGHT_*`)
- SEPA checklist evaluates against CONFIG.md thresholds
- Watchlist respects `MAX_WATCHLIST_SIZE` and `WATCHLIST_EXPIRY_DEFAULT_DAYS`
- Chart data is point-in-time (no future data leak)
- Earnings blackout symbols show ⚠️ indicator
- Regime determines which candidates are actionable (RISK_OFF = none)
- All data sources show freshness timestamps
