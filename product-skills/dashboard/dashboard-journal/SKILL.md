---
name: dashboard-journal
description: >
  Trade journal interface for viewing, searching, and enriching journal
  entries. Shows structured trade reflections with setup screenshots,
  entry/exit rationale, rule adherence assessment, and lessons learned.
  Supports tagging, filtering, pattern recognition, and export for
  quarterly reviews.
version: 0.1.0
license: Apache-2.0
metadata:
  hermes:
    tags: [UI, Dashboard, Journal, Review, Learning, Trading, Swing-Trading]
    related_skills: [trade-journal, weekly-review, monthly-review, quarterly-strategy-review, explain-performance]
---

# Dashboard — Trade Journal

**The journal is a learning tool, not a vanity tracker. It must
surface mistakes as prominently as wins. Every closed trade MUST
have a journal entry — the system prompts for one at EOD if missing.**

**Shipped route:** `/reflections` (title Trade Reflections). `/journal` redirects there. Do not add a second reflections product. Records come from `trade-reflection`.

## Layout

```
┌─────────────────────────────────────────────────────────────┐
│  [PAPER]  Trade Journal      42 entries     [+ New Entry]   │
├──────────┬──────────────────────────────────────────────────┤
│          │                                                  │
│ FILTERS  │  JOURNAL ENTRIES                                 │
│ ┌──────┐ │  ┌────────────────────────────────────────────┐  │
│ │Date  │ │  │ #42  AAPL  +1.2R  VCP  Closed 10/31       │  │
│ │Range │ │  │ ✅ Followed plan. Trail worked.            │  │
│ │      │ │  │ Tags: #discipline #trail-stop              │  │
│ │Setup │ │  ├────────────────────────────────────────────┤  │
│ │Type  │ │  │ #41  TSLA  -1.0R  Breakout  Closed 10/30  │  │
│ │      │ │  │ ❌ Entered on low volume. Lesson: check    │  │
│ │Result│ │  │ Tags: #mistake #volume-confirm             │  │
│ │      │ │  ├────────────────────────────────────────────┤  │
│ │Tags  │ │  │ #40  NVDA  +2.3R  VCP  Closed 10/29       │  │
│ │      │ │  │ ✅ Best trade of the month. Held runner.   │  │
│ │Search│ │  │ Tags: #patience #runner                    │  │
│ └──────┘ │  └────────────────────────────────────────────┘  │
│          │                                                  │
└──────────┴──────────────────────────────────────────────────┘
```

## Journal Entry Detail

```
┌─────────────────────────────────────────────────────────────┐
│  TRADE JOURNAL — #42 AAPL  VCP  +1.2R                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌── TRADE SUMMARY ────────────────────────────────────┐    │
│  │ Symbol:    AAPL         Setup:     VCP               │    │
│  │ Entry:     $196.20      Exit:      $203.60           │    │
│  │ Quantity:  85           Hold:      4 days            │    │
│  │ Risk:      $525.70      P&L:       $629.00           │    │
│  │ R-multiple: +1.2R       Exit reason: Target hit      │    │
│  │ Initial stop: $190.00   Final stop:  $199.50         │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── SETUP SNAPSHOT ───────────────────────────────────┐    │
│  │ (Daily chart at time of entry with annotations)      │    │
│  │  - Buy point marked                                  │    │
│  │  - VCP contractions labeled                          │    │
│  │  - Volume pattern highlighted                        │    │
│  │  - Moving averages visible                           │    │
│  │  - RS line overlay                                   │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── ENTRY RATIONALE ─────────────────────────────────┐    │
│  │ Why I took this trade:                               │    │
│  │ - 4 contractions, final squeeze to 3.2% range        │    │
│  │ - RS rating 84, new all-time RS high                 │    │
│  │ - Post-earnings drift after 10/28 beat               │    │
│  │ - RISK_ON regime, 64% breadth                        │    │
│  │ - SEPA 8/8 criteria met                              │    │
│  │                                                      │    │
│  │ What could go wrong:                                  │    │
│  │ - Market-wide pullback (VIX rising)                   │    │
│  │ - Sector rotation out of tech                         │    │
│  │ - Gap down on macro news                              │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── EXIT ANALYSIS ───────────────────────────────────┐    │
│  │ Exit reason: Take-profit hit at $208.40 (partial)    │    │
│  │ Remaining runner: 25 shares with trail at $199.50    │    │
│  │ MFE: $210.80 (+7.4%)   Capture: 83% of MFE          │    │
│  │ MAE: $194.10 (-1.1%)   Never seriously threatened    │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── RULE ADHERENCE ──────────────────────────────────┐    │
│  │ ✅ Position size within risk limits                   │    │
│  │ ✅ Stop placed immediately after entry                │    │
│  │ ✅ Setup met SEPA criteria                            │    │
│  │ ✅ Regime was RISK_ON                                 │    │
│  │ ✅ Not within earnings blackout                       │    │
│  │ ✅ Volume confirmed on breakout day                   │    │
│  │ ⬜ Not applicable: sector limit (only 1 tech open)    │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  ┌── LESSONS LEARNED ─────────────────────────────────┐    │
│  │ What I did well:                                      │    │
│  │ - Patient entry, waited for tight squeeze             │    │
│  │ - Trailed stop properly, didn't sell too early        │    │
│  │                                                       │    │
│  │ What I could improve:                                 │    │
│  │ - Could have sized up (only used 0.6% risk)           │    │
│  │ - Next time trust the trail more on a runner          │    │
│  │                                                       │    │
│  │ Would I take this trade again? YES                    │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                             │
│  Tags: #discipline #trail-stop #vcp #earnings-drift         │
│                                                             │
│  [Edit]  [View Position Detail]  [View Approval]            │
└─────────────────────────────────────────────────────────────┘
```

## Filters

### By Date
- Date range picker with presets (This week, Last week, This month,
  Last month, This quarter, YTD, All)

### By Setup Type
- Checkboxes: VCP, Pullback, Breakout, PEAD, Other

### By Result
- Winners only (R > 0)
- Losers only (R < 0)
- Breakeven (R ≈ 0)
- Big winners (R > 2)
- Big losers (R < -0.5)

### By Tags
- Tag cloud showing all used tags with frequency
- Click tag to filter
- Multi-tag filter with AND/OR

### Full-text Search
- Search across all journal text: rationale, lessons, notes
- Highlight matches in results

## Journal Entry Creation

When a trade closes, prompt for journal entry:

1. **Auto-populated fields** (from trade data):
   - Symbol, setup, entry/exit prices, R-multiple
   - Hold period, risk amount, fill details
   - Regime at entry, regime at exit

2. **User-provided fields**:
   - Entry rationale (free text)
   - Exit analysis (free text)
   - Lessons learned (free text)
   - "Would I take this again?" (Yes / No / Maybe)
   - Tags (autocomplete from existing tags)

3. **Auto-generated fields**:
   - Rule adherence checklist (from trade data vs CONFIG.md)
   - MFE/MAE (from price data during hold)
   - Setup snapshot (chart at time of entry)

## Analytics Panel

### Pattern Recognition
- Most common tags across losses
- Most common tags across wins
- Average R by tag
- Mistake frequency trend (are you improving?)

### Streak Analysis
- Current win/loss streak
- Longest win/loss streak
- Average recovery time after a loss

### Rule Adherence Score
- % of trades that followed all rules
- Which rules are most often broken
- R-multiple for rule-following vs rule-breaking trades

## Export

- CSV: all journal entries with structured fields
- PDF: formatted journal for review meetings
- Markdown: for external sharing

## Verification

- Every closed trade has a corresponding journal entry (or pending prompt)
- Auto-populated fields match broker-confirmed trade data
- R-multiples calculated correctly from fills and initial risk
- MFE/MAE use actual intraday high/low during holding period
- Tags are stored persistently and searchable
- Rule adherence checklist matches CONFIG.md parameters at time of trade
- Setup snapshot shows chart as it appeared at entry (no future data)
- Date filters correctly handle market holidays and weekends
