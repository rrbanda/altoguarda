---
name: dashboard-risk
description: >
  Real-time risk monitoring dashboard showing portfolio heat map,
  circuit breaker status, position correlation matrix, sector
  concentration, buying power, and risk policy configuration. The
  command center for understanding current portfolio risk exposure
  at a glance. Read-only unless owner-approved changes are pending.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Risk, Portfolio, Circuit-Breaker, Trading, Swing-Trading]
    related_skills: [portfolio-risk-gate, risk-sizing, emergency-procedures, configure-strategy]
---

# Dashboard — Risk Monitor

**Risk calculations are deterministic and use CONFIG.md parameters.
This page shows the same data that `portfolio-risk-gate` uses to
make ALLOW/BLOCK decisions. If the numbers here don't match the
gate's output, there is a bug.**

## Layout

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef stop fill:#DC2626,stroke:#7F1D1D,color:#FFFFFF,stroke-width:2px
  classDef go fill:#16A34A,stroke:#14532D,color:#FFFFFF,stroke-width:2px
  classDef db fill:#0F172A,stroke:#020617,color:#F8FAFC,stroke-width:2px
  classDef broker fill:#7C3AED,stroke:#4C1D95,color:#FFFFFF,stroke-width:2px
  Head["Risk monitor · regime"]
  Br["Circuit breakers"]
  subgraph mid["Exposure"]
    direction LR
    Heat["Position heat map"]
    Sec["Sector exposure"]
  end
  Corr["Correlation matrix"]
  Bp["Buying power"]
  Pol["Risk policy"]
  Head ==> Br ==> mid ==> Corr ==> Bp ==> Pol
  class Head,Bp you
  class Br stop
  class Heat,Sec ask
  class Corr broker
  class Pol db
  style mid fill:#FFF7ED,stroke:#EA580C,stroke-width:2px,color:#9A3412

```

## Section 1 — Circuit Breaker Dashboard

Four gauges with real-time values:

### Daily P&L Gauge
- Current value: today's realized + unrealized P&L as % of equity
- Threshold: `DAILY_LOSS_LIMIT_PCT` (2.0%)
- Warning at: `DAILY_LOSS_WARNING_PCT` (1.5%)
- State machine: NORMAL → WARNING → TRIGGERED
- When triggered: red banner "NEW ENTRIES BLOCKED — daily loss limit"

### Drawdown Gauge
- Current value: % below equity high-water mark
- Threshold: `MAX_DRAWDOWN_PAUSE_PCT` (6.0%)
- Warning at: `MAX_DRAWDOWN_WARNING_PCT` (4.0%)
- Hard stop at: 10% (triggers managed closure)
- When triggered: shows recovery target (`DRAWDOWN_RESUME_PCT`)

### Portfolio Heat Gauge
- Current value: sum of all position risks if every stop hit
- Threshold: regime-specific max (`HEAT_MAX_RISK_ON` = 3.0%)
- Color: green (< 50%), yellow (50-80%), orange (80-100%), red (> 100%)

### Position Count Gauge
- Current value: number of open positions
- Threshold: regime-specific max (`MAX_POSITIONS_RISK_ON` = 6)

## Section 2 — Position Heat Map

Visual representation of risk per position:

- Each position is a colored bar proportional to its risk contribution
- Color: green (< 0.5% risk), yellow (0.5-0.75%), orange (0.75-1.0%),
  red (> 1.0% — exceeds `RISK_PCT_MAX`)
- Hover: symbol, quantity, stop distance, risk amount ($), risk (%)
- Sum bar at bottom: total portfolio heat

## Section 3 — Sector Exposure

- Pie chart or stacked bar of notional exposure by GICS sector
- Warning if any sector exceeds `MAX_POSITIONS_SAME_SECTOR` (2)
- Table: sector, # positions, notional exposure, % of portfolio

## Section 4 — Correlation Matrix

- Heatmap of pairwise correlations between open positions
- β > 0.7 highlighted in amber (triggers `CORRELATION_REDUCTION_PCT`)
- Calculated from 60-day daily returns
- Tooltip: exact correlation value and adjusted heat

## Section 5 — Buying Power

- Cash balance (broker-confirmed)
- Unsettled cash (T+1 settlement pending)
- Available buying power for new positions
- Maximum next position size (based on remaining heat capacity)
- Settlement timeline: "Sell proceeds from 10/30 available 10/31"

## Section 6 — Risk Policy Summary

Read-only view of current CONFIG.md risk parameters:
- Per-trade risk by regime
- Heat limits by regime
- Position count limits
- Circuit breaker thresholds
- Strategy version and policy version
- Last parameter change date and description

## Section 7 — Risk Event Log

Chronological log of risk-related events:

| Time | Event | Detail |
|------|-------|--------|
| 14:22 | HEAT WARNING | Heat at 2.7% (90% of RISK_ON max) |
| 11:15 | GATE: ALLOW | AAPL entry approved (heat would be 2.4%) |
| 09:45 | REGIME CHANGE | MODERATE → RISK_ON (breadth improved) |

## Stress Scenarios (optional panel)

### What-if analysis
- "If all positions hit their stops simultaneously": total loss = X%
- "If the market drops 5% today": estimated portfolio impact
- "If VIX spikes to 30": regime change, new heat limit, positions at risk

These are estimates, not guarantees. Label clearly as hypothetical.

## Verification

- Circuit breaker values match `portfolio-risk-gate` output exactly
- Heat calculation matches manual sum of individual position risks
- Correlation matrix uses correct lookback period (60 days)
- Buying power matches broker-confirmed available balance
- Sector exposure uses correct GICS classification
- Risk policy section matches CONFIG.md values exactly
- All values update in real-time as positions and prices change
- Warning/triggered states match gate BLOCK decisions
