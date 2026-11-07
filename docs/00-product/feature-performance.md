# Feature Spec: Performance, Reporting & Learning Loop

**Status:** DRAFT
**Date:** 2026-11-02
**PRD IDs:** AR-F12 (Reporting), AR-F15 (Historical Evaluation)

---

## 1. Purpose

Performance tracking answers: *"Is the system actually making money, and is it improving over time?"* It computes broker-backed P&L, tracks R-multiples, and feeds a learning loop where post-trade reflections inform future analyses.

---

## 2. Performance Metrics

Computed from closed positions (broker-confirmed fills only):

| Metric | Description |
|--------|-------------|
| Win rate | % of trades with positive R-multiple |
| Average R | Mean R-multiple across all trades |
| Profit factor | Gross wins / gross losses |
| Expectancy | (Win% × Avg Win) - (Loss% × Avg Loss) |
| Max consecutive losses | Worst losing streak |
| Average holding days | Mean trade duration |
| Total realized P&L | Sum of all closed trade P&L |
| By setup type | Win rate, avg R per VCP/PULLBACK/BREAKOUT/etc. |
| By month | Monthly P&L and trade count |

---

## 3. Settlement & Learning Loop

The TradingAgents-inspired learning loop:

```
Position closed (broker-confirmed)
    │
    ▼
┌──────────────────────────────────┐
│  Settlement Service (background)  │
│  1. Detect unsettled positions    │
│  2. Compute: raw return, alpha    │
│     vs SPY, R-multiple, hold days │
│  3. Create trade reflection       │
└──────────────┬───────────────────┘
               │
               ▼
┌──────────────────────────────────┐
│  Agent Reflection (Hermes)       │
│  1. Fetch trade outcome data     │
│  2. Write thesis assessment      │
│     (CONFIRMED / INVALIDATED)    │
│  3. Extract reusable lesson      │
│  4. POST to /api/reflections     │
└──────────────┬───────────────────┘
               │
               ▼
┌──────────────────────────────────┐
│  Future Analyses                  │
│  GET /api/reflections/context     │
│  → Injected as "Past Lessons"    │
│  → Informs scoring & debate      │
└──────────────────────────────────┘
```

### Reflection Fields

| Field | Description |
|-------|-------------|
| `thesisOutcome` | CONFIRMED, PARTIAL, INVALIDATED, or INCONCLUSIVE |
| `lesson` | Reusable insight extracted by the agent |
| `rMultiple` | Actual R-multiple achieved |
| `alphaReturn` | Return vs SPY over same period |
| `setupType` | VCP, PULLBACK, BREAKOUT, etc. |

---

## 4. UI Pages

**Performance** (`/performance`): Equity curve chart, R-distribution histogram, monthly returns heatmap, trade statistics summary, breakdown by setup type.

**Reflections** (`/reflections`): Post-trade reflections with thesis outcomes, lessons learned, R-multiples. Filterable by outcome (confirmed/invalidated) and setup type.

---

## 5. API Routes

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/settlement` | POST | Trigger settlement scan (also runs on background job) |
| `/api/reflections` | GET | List reflections with filters |
| `/api/reflections` | POST | Agent creates a reflection |
| `/api/reflections/context` | GET | Past lessons for a symbol (used by analysis) |

---

## 6. Implementation Status

| Component | Status |
|-----------|--------|
| Performance service (stats computation) | ✅ Built |
| Settlement service (auto-detect + score) | ✅ Built |
| Agent reflection trigger (Hermes writes reflections) | ✅ Built |
| Past context injection into analysis | ✅ Built |
| Performance page (equity curve, R-distribution) | ✅ Built |
| Reflections page | ✅ Built |
| Background settlement scan job | ✅ Built |
| Historical backtesting | ⬜ Not yet built |
