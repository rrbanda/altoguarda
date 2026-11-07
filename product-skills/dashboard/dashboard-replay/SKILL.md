---
name: dashboard-replay
description: >
  Historical replay and demo viewer with timeline controls, simulated
  trade execution, and annotated decision points. Lets users walk
  through past market days with the Altoguarda pipeline to understand
  how the system would have behaved. Clearly labeled as REPLAY —
  never presented as live or predictive.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Replay, Demo, Historical, Simulation, Trading, Swing-Trading]
    related_skills: [demo-replay, backtest-strategy, dashboard-performance, explain-performance]
---

# Dashboard — Replay & Demo

**All data on this page is historical simulation. Every element must be
labeled "REPLAY" or "DEMO." There is no predictive capability. The
system replays what it would have done given historical data and
current CONFIG.md parameters.**

## Layout

```mermaid
%%{init: {"theme":"base","themeVariables":{"fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#0F172A"}}}%%
flowchart TB
  classDef ask fill:#F59E0B,stroke:#B45309,color:#1C1917,stroke-width:2px
  classDef you fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF,stroke-width:2px
  classDef web fill:#059669,stroke:#064E3B,color:#FFFFFF,stroke-width:2px
  classDef agent fill:#EA580C,stroke:#9A3412,color:#FFFFFF,stroke-width:2px
  Controls["REPLAY badge · date · speed · play · pause"]
  Time["Timeline<br/>scan, entry, stop trail"]
  View["Replay view<br/>overview layout at the replay clock"]
  Log["Decision log<br/>scan, eval, risk, entry, stop"]
  Controls ==> Time ==> View ==> Log
  class Controls ask
  class Time you
  class View web
  class Log agent
```

## Timeline Controls

### Date Selector
- Calendar picker to choose any historical trading day
- Quick navigation: yesterday, last week, specific notable days
- Only dates with available historical data are selectable

### Playback Controls
- **Play** (▶): advance time automatically
- **Pause** (⏸): stop at current moment
- **Step** (⏭): advance to next decision point
- **Speed**: 1x (real-time), 5x, 15x, 60x, "Skip to next event"
- **Scrub**: drag timeline to any point in the day

### Decision Points
Markers on the timeline for significant events:
- 🔍 Market scan completed
- 📊 Setup evaluated
- ✅ Risk gate decision
- 📝 Trade proposal created
- 🔐 Approval (auto-approved in replay)
- 📈 Entry executed
- 📉 Stop trailed
- 🏁 Exit executed
- ⚠️ Alert triggered

## Replay View

The replay renders the same UI components as the live dashboard
but with historical data at the replay timestamp:

### What is shown at each moment
- Market data (prices, volume) as of that moment
- Regime assessment as of that moment
- Positions and orders as they existed
- Risk metrics calculated from historical state
- Agent decisions with reasoning

### Point-in-time accuracy
- No future data leak: data shown is strictly ≤ replay timestamp
- Moving averages use only data available at that point
- SEPA criteria evaluated with historical values
- Regime uses breadth data as of that date

## Decision Log

Scrollable log of every agent decision during the replay:

| Time | Type | Decision | Detail |
|------|------|----------|--------|
| 09:15 | BRIEFING | Morning briefing generated | 3 positions, RISK_ON |
| 09:18 | SCAN | 8 candidates found | VCP: 3, Pullback: 3, Breakout: 2 |
| 09:42 | EVALUATE | AAPL: score 87 | SEPA 8/8, VCP 4 contractions |
| 09:44 | RISK | ALLOW | Heat 0.6% → 1.3%, within limit |
| 09:45 | ENTRY | BUY 85 AAPL @ $196.20 | Bracket submitted |
| 14:22 | TRAIL | Stop $188 → $190 | Swing low method |
| 16:15 | EOD | Review complete | All stops confirmed |

Each log entry expandable to show:
- Full agent reasoning
- CONFIG.md parameters used
- Data inputs and their sources
- Risk calculations

## Multi-Day Replay

### Campaign Mode
- Select a date range (e.g., Oct 1-31, 2026)
- Play through multiple trading days
- Skip non-trading days automatically
- Show cumulative equity curve building over time

### Outcome Comparison
Split view:
- Left: what the system WOULD have done
- Right: what actually happened (if paper/live trades exist)
- Delta: where decisions diverged and why

## Demo Scenarios

### Pre-built scenarios
Curated examples that demonstrate specific capabilities:

| Scenario | Duration | Shows |
|----------|----------|-------|
| "First Trade" | 1 day | Full pipeline: scan → evaluate → approve → entry |
| "Time Stop Exit" | 3 days | Position hitting holding period limit |
| "Stop Hit" | 2 days | Stop-loss triggering correctly |
| "Regime Change" | 5 days | RISK_ON → CAUTIOUS transition, position reduction |
| "Circuit Breaker" | 1 day | Daily loss limit triggered |
| "Trail to Win" | 8 days | Trailing stop capturing a runner |
| "Earnings Avoidance" | 3 days | Exiting before earnings blackout |

Each scenario starts with a briefing explaining what to watch for.

## Chart Annotations

During replay, the candidate/position charts show:
- Entry and exit points with timestamps
- Stop level changes over time
- Regime changes overlaid on price
- Decision points marked
- "What the system saw" vs "what happened next" separator

## Export

- Decision log as CSV or JSON
- Replay session summary as PDF
- Annotated chart screenshots
- R-multiple summary for replayed trades

## Verification

- All replay data uses historical market data only
- No future data is accessible at any replay timestamp
- Moving averages, RSI, volume averages use only prior data
- Regime assessment uses historical breadth values
- Risk gate uses CONFIG.md parameters (current version)
- Decision log is deterministic (same date = same decisions)
- "REPLAY" label is visible on every page element
- Cannot submit real orders from replay mode
- Demo scenarios use real historical data, not synthetic
