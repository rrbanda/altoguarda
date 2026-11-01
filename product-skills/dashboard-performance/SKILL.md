---
name: dashboard-performance
description: >
  Performance analytics dashboard with equity curves, trade attribution,
  R-multiple distributions, regime-correlated returns, setup-type
  breakdown, drawdown analysis, and benchmark comparison. Separates
  paper/live/replay results. Never presents paper results as live
  evidence. Provides the data foundation for weekly, monthly, and
  quarterly review skills.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Performance, Analytics, P&L, Trading, Swing-Trading]
    related_skills: [explain-performance, weekly-review, monthly-review, quarterly-strategy-review, trade-journal, backtest-strategy]
---

# Dashboard — Performance Analytics

**Per performance-and-validation.md: "Broker reconciled fills and fees are
the source of truth for actual trading performance." Never annualize a
small sample. Always label the data source (paper/live/replay).**

## Page Header

```
Performance Analytics          [Paper ▾]  [Last 90 days ▾]  [Export CSV]
──────────────────────────────────────────────────────────────────────────
```

- **Data source selector**: Paper / Live / Both (side-by-side) / Replay
  (clearly labeled as simulated)
- **Date range picker**: Presets (7d, 30d, 90d, YTD, 1Y, All) + custom
- **Export**: CSV of all trade data for external analysis

## Section 1 — Summary Statistics Cards

```
┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐
│ Total R    │ │ Win Rate   │ │ Profit     │ │ Expectancy │
│ +12.3R     │ │ 47%        │ │ Factor     │ │ 0.24R      │
│ (42 trades)│ │ (20W/22L)  │ │ 1.65       │ │ per trade  │
└────────────┘ └────────────┘ └────────────┘ └────────────┘

┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐
│ Max DD     │ │ Sharpe     │ │ Best Trade │ │ Worst Trade│
│ -4.2%      │ │ 0.82       │ │ +3.1R AEHR │ │ -1.0R SMCI │
│ (recovered)│ │ (ann.)     │ │ VCP 8 days │ │ Stop hit   │
└────────────┘ └────────────┘ └────────────┘ └────────────┘
```

All metrics defined in `explain-performance` skill.
Each card is clickable → drill-down to the contributing trades.

## Section 2 — Equity Curve

### Primary chart (full width)
- Line chart: portfolio equity over time
- SPY benchmark overlay (togglable, normalized to same start)
- Alpha shading between strategy and benchmark
- Drawdown regions highlighted in red
- Annotations for:
  - Regime changes (vertical lines with regime label)
  - Circuit breaker events (red markers)
  - Strategy parameter changes (purple markers)

### Sub-chart: Drawdown
- Inverted area chart showing drawdown depth
- Max drawdown highlighted
- Drawdown duration markers
- Recovery time annotations

### Controls
- Linear / logarithmic scale toggle
- Show/hide benchmark
- Show/hide annotations
- Zoom: click-drag to zoom into date range

## Section 3 — Trade Analysis

### R-Multiple Distribution (histogram)
- X-axis: R-multiple buckets (-2R to +5R in 0.25R steps)
- Y-axis: trade count
- Color: red for losses, green for winners, gray for breakeven
- Mean R line, median R line
- Expectancy annotation
- Tooltip: specific trades in each bucket

### Trade Scatter (scatter plot)
- X-axis: holding period (days)
- Y-axis: R-multiple achieved
- Color: setup type (VCP, Pullback, Breakout, PEAD)
- Size: position size (% of equity)
- Quadrants:
  - Top-left: fast winners (ideal)
  - Top-right: slow winners (acceptable)
  - Bottom-left: fast losers (stop working)
  - Bottom-right: slow losers (time stop needed?)

### Win/Loss Streak Chart
- Bar chart: consecutive wins and losses
- Helps identify: is the system streaky? Are losing streaks
  within expected distribution?

## Section 4 — Breakdown Analysis

### By Setup Type

| Setup | Trades | Win% | Avg R | Total R | Best | Worst |
|-------|--------|------|-------|---------|------|-------|
| VCP | 15 | 53% | +0.4R | +6.0R | +3.1R | -1.0R |
| Pullback | 12 | 42% | +0.2R | +2.4R | +2.1R | -1.0R |
| Breakout | 10 | 40% | +0.1R | +1.0R | +1.8R | -1.0R |
| PEAD | 5 | 60% | +0.6R | +2.9R | +2.5R | -0.8R |

Click any row → show the specific trades.

### By Market Regime

| Regime | Trades | Win% | Avg R | Total R |
|--------|--------|------|-------|---------|
| RISK_ON | 25 | 52% | +0.3R | +7.5R |
| MODERATE | 12 | 42% | +0.2R | +2.4R |
| CAUTIOUS | 5 | 40% | -0.1R | -0.5R |

Helps answer: should we trade in CAUTIOUS at all?

### By Sector
- Pie chart or bar chart showing trades per GICS sector
- Win rate and total R per sector
- Identifies sector concentration risk

### By Day of Week / Month
- Heatmap showing entry success by day of week
- Monthly returns bar chart

## Section 5 — MFE / MAE Analysis

### Maximum Favorable Excursion (MFE)
- Scatter: X = MFE (max unrealized gain during trade), Y = actual R
- Shows: are we leaving money on the table?
- If MFE >> actual R consistently, the trailing stop methodology needs work

### Maximum Adverse Excursion (MAE)
- Scatter: X = MAE (max unrealized loss during trade), Y = actual R
- Shows: are our stops too tight or too loose?
- Winners should have small MAE; losers should cluster near -1R

### Exit Analysis
- How much of MFE was captured?
- Average MFE capture ratio = actual R / MFE
- Goal: > 50% capture of MFE

## Section 6 — Benchmark Comparison

### Vs SPY (default benchmark)
- Calendar month returns: strategy vs SPY (side-by-side bars)
- Cumulative return difference (rolling alpha)
- Beta calculation
- Information ratio

### Vs Buy-and-Hold
- If you had just held SPY with the same capital, what would you have?
- Important context: swing trading adds effort and risk

## Section 7 — Risk-Adjusted Metrics

| Metric | Value | Benchmark | Notes |
|--------|-------|-----------|-------|
| Sharpe | 0.82 | 0.65 (SPY) | Risk-adjusted return |
| Sortino | 1.15 | 0.78 | Downside-only risk |
| Calmar | 2.1 | 1.4 | Return / max drawdown |
| Recovery factor | 3.5 | — | Total return / max DD |
| Ulcer Index | 3.2 | 5.1 | Drawdown severity |
| Win/loss ratio | 1.8 | — | Avg win / avg loss |

## Export and Reporting

### CSV Export
- Full trade list with all fields
- Daily equity values
- Monthly summary statistics

### PDF Report (for reviews)
- One-page summary for weekly review
- Multi-page report for monthly/quarterly review
- Includes all charts and tables
- Paper/Live clearly labeled

## Verification

- All P&L matches broker-confirmed fills
- Paper and live results are NEVER combined without clear labels
- Benchmark comparison uses identical time periods
- Sharpe calculation uses correct annualization
- MFE/MAE calculated from intraday highs/lows during position hold
- Export data matches what's displayed on screen
- No survivorship bias in displayed results (closed losers visible)
- Drawdown calculation uses peak equity, not initial equity
